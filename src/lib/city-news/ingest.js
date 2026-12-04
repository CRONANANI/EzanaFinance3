/**
 * City news ingestion run. Called by /api/cron/city-news-ingest every 15 minutes.
 *
 *   1. pick a bounded slice of work per provider (persistent cursor + daily budget)
 *   2. fetch within rate limits (GDELT one request per 8 s, sequential, stops on throttle and
 *      then cools down before the next attempt)
 *   3. validate, normalize, dedupe (canonical URL, publisher+headline, syndicated copies)
 *   4. classify every article against every registered city (deterministic, no model)
 *   5. store articles that matched at least one city, and their matches
 *   6. record provider health with a precise status; send breaking alerts for new matches
 *   7. report the cities whose stored news changed, so the caller can invalidate their cache
 *
 * Statuses kept apart (per provider, and in the run's `errors`): ok, empty (a successful search
 * with no results), partial (some requests failed), rate_limited, cooldown (skipped after a
 * throttle), invalid_query, invalid_response, provider_error, not_configured, budget (daily
 * slice used up), and db_failure for the store step.
 *
 * One shared ingest serves every visitor and every follower of a city: following a city never
 * adds an upstream request. Idempotent: ids are canonical-URL hashes, matches upsert, alerts are
 * claimed per user and article.
 */
import { OFFICIAL_FEEDS } from '@/config/cityNewsFeeds';
import { classifyForAllCities, CLASSIFIER_VERSION } from './classify.js';
import { dedupeArticles } from './normalize.js';
import {
  GDELT_COOLDOWN_MS,
  GDELT_THROTTLE_BACKOFF_MS,
  GDELT_BATCH_MAX_RECORDS,
  GDELT_UNITS_AFTER_BACKOFF,
  GDELT_SPACING_MS,
  GDELT_UNITS_PER_RUN,
  MARKETAUX_CALLS_PER_RUN,
  MARKETAUX_DEFAULT_DAILY_CALLS,
  FINNHUB_CALLS_PER_RUN,
  RSS_MIN_INTERVAL_MS,
  buildGdeltQuery,
  callsAllowed,
  finnhubTickers,
  marketauxUnits,
  nextGdeltUnits,
  nextSlice,
} from './queries.js';
import {
  fetchGdelt,
  fetchMarketauxCountry,
  fetchFinnhubCompany,
  fetchOfficialFeed,
  readNewsCache,
} from './providers.js';
import {
  readProviderStates,
  storeMatched,
  writeProviderState,
  isMissingTable,
  reclassifyStale,
} from './store.js';
import { deliverBreaking } from './notify.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OK_STATUSES = new Set(['ok', 'empty']);

export function enabledProviders(env = process.env) {
  const raw = String(env.CITY_NEWS_PROVIDERS || 'gdelt,marketaux,finnhub,rss,news_cache');
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/** Roll per-request outcomes up into one provider status. */
export function providerStatus(outcomes) {
  if (!outcomes.length) return 'empty';
  const okCount = outcomes.filter((o) => OK_STATUSES.has(o.status)).length;
  if (okCount === outcomes.length) return outcomes.some((o) => o.status === 'ok') ? 'ok' : 'empty';
  if (okCount > 0) return 'partial';
  if (outcomes.some((o) => o.status === 'rate_limited')) return 'rate_limited';
  return outcomes.find((o) => !OK_STATUSES.has(o.status))?.status || 'provider_error';
}

/** Is GDELT still cooling down after a throttle? */
export function inCooldown(state, now = Date.now()) {
  if (!state?.last_error || !/rate_limited/.test(String(state.last_error))) return false;
  const at = state.last_error_at ? new Date(state.last_error_at).getTime() : 0;
  return now - at < GDELT_COOLDOWN_MS;
}

const statusOf = (r) =>
  r.error === 'not_configured'
    ? 'not_configured'
    : r.error === 'rate_limited'
      ? 'rate_limited'
      : r.error
        ? 'provider_error'
        : r.articles.length
          ? 'ok'
          : 'empty';

export async function runCityNewsIngest(
  admin,
  { now = new Date(), log = () => {}, deliver = true } = {},
) {
  const today = now.toISOString().slice(0, 10);
  const enabled = enabledProviders();
  const { states, error: stateErr } = await readProviderStates(admin);
  if (stateErr && isMissingTable(stateErr)) {
    return {
      ok: false,
      reason: 'not_provisioned',
      detail: 'Apply supabase/migrations/20261204090000_market_city_news.sql',
    };
  }

  const batches = [];
  const health = {};
  const statuses = {};

  /** Record one provider's run. `status` is one of the statuses in the header. */
  const record = (provider, { status, articles = [], calls = 0, detail = null }, extra = {}) => {
    const prev = states[provider] || {};
    const sameDay = String(prev.day || '') === today;
    statuses[provider] = status;
    const success = OK_STATUSES.has(status) || status === 'partial';
    const skipped = status === 'cooldown' || status === 'budget';
    let outcome = {};
    if (success) {
      outcome = {
        last_success_at: now.toISOString(),
        consecutive_failures: 0,
        last_error:
          status === 'partial' ? `partial${detail ? `: ${detail}` : ''}`.slice(0, 200) : null,
      };
    } else if (!skipped) {
      outcome = {
        last_error: `${status}${detail ? `: ${detail}` : ''}`.slice(0, 200),
        last_error_at: now.toISOString(),
        consecutive_failures: (prev.consecutive_failures || 0) + 1,
      };
    }
    health[provider] = {
      day: today,
      calls_today: (sameDay ? prev.calls_today || 0 : 0) + calls,
      last_run_at: now.toISOString(),
      last_count: articles.length,
      ...outcome,
      ...extra,
    };
  };

  /* ── GDELT: keyless, attribution required, primary international discovery ── */
  const gdeltRun = [];
  if (enabled.has('gdelt')) {
    const st = states.gdelt || {};
    if (inCooldown(st, now.getTime())) {
      record('gdelt', { status: 'cooldown' });
      log('gdelt', { status: 'cooldown', since: st.last_error_at });
    } else {
      const start = Math.max(0, Math.floor(Number(st.cursor) || 0));
      const { units } = nextGdeltUnits(start, GDELT_UNITS_PER_RUN);
      const outcomes = [];
      let got = [];
      let calls = 0;
      let advanced = 0;
      /* Leave the rest of the 300 s run for the other providers and the store step. */
      const gdeltDeadline = Date.now() + 200000;
      let backedOff = false;
      let budget = units.length;
      for (let i = 0; i < units.length && i < budget && Date.now() < gdeltDeadline; i++) {
        const u = units[i];
        const label =
          u.kind === 'batch'
            ? `${u.family}#${u.part}[${u.cities.slice(0, 3).join(',')}${u.cities.length > 3 ? ',…' : ''}]`
            : `${u.kind}:${u.id}:${u.family}`;
        const maxRecords = u.kind === 'batch' ? GDELT_BATCH_MAX_RECORDS : undefined;
        const q = buildGdeltQuery(u);
        if (!q) {
          advanced = i + 1;
          continue;
        }
        if (calls > 0) await sleep(GDELT_SPACING_MS); // eslint-disable-line no-await-in-loop
        let r = await fetchGdelt(q, { now, maxRecords }); // eslint-disable-line no-await-in-loop
        calls += r.calls;
        if (r.status === 'rate_limited') {
          /* First throttle of the run: walk the whole backoff ladder. Later throttle: one step. */
          const ladder = backedOff
            ? GDELT_THROTTLE_BACKOFF_MS.slice(0, 1)
            : GDELT_THROTTLE_BACKOFF_MS;
          for (const wait of ladder) {
            if (Date.now() + wait > gdeltDeadline) break;
            await sleep(wait); // eslint-disable-line no-await-in-loop
            r = await fetchGdelt(q, { now, maxRecords }); // eslint-disable-line no-await-in-loop
            calls += r.calls;
            if (r.status !== 'rate_limited') break;
          }
          if (!backedOff) {
            backedOff = true;
            budget = Math.min(budget, i + GDELT_UNITS_AFTER_BACKOFF);
          }
        }
        outcomes.push({ status: r.status, unit: label });
        gdeltRun.push({ unit: label, status: r.status, raw: r.raw ?? 0, kept: r.articles.length });
        if (r.status === 'rate_limited') {
          /* GDELT keeps throttling for a while after a violation: stop, cool down, and retry this
             unit first next time (the cursor does not move past it). */
          break;
        }
        advanced = i + 1;
        if (r.articles.length) {
          batches.push(r.articles);
          got = got.concat(r.articles);
        }
      }
      const status = providerStatus(outcomes);
      const failed = outcomes.filter((o) => !OK_STATUSES.has(o.status));
      record(
        'gdelt',
        {
          status,
          articles: got,
          calls,
          detail: failed.length
            ? failed
                .map((o) => `${o.unit} ${o.status}`)
                .slice(0, 3)
                .join('; ')
            : null,
        },
        { cursor: start + advanced },
      );
      /* A throttle mid-run still starts the cooldown, even when earlier requests succeeded. */
      if (failed.some((o) => o.status === 'rate_limited')) {
        health.gdelt.last_error = `rate_limited: ${health.gdelt.last_error || 'throttled'}`.slice(
          0,
          200,
        );
        health.gdelt.last_error_at = now.toISOString();
      }
      log('gdelt', { status, calls, articles: got.length, units: gdeltRun.length });
    }
  }

  /* ── Marketaux: shared free quota, small daily slice ── */
  if (enabled.has('marketaux')) {
    const budget =
      Number(process.env.CITY_NEWS_MARKETAUX_DAILY_CALLS) || MARKETAUX_DEFAULT_DAILY_CALLS;
    const st = states.marketaux || {};
    const allowed = callsAllowed(
      { day: String(st.day || ''), callsToday: st.calls_today },
      { today, dailyBudget: budget, perRun: MARKETAUX_CALLS_PER_RUN },
    );
    if (!allowed) {
      record('marketaux', { status: 'budget' });
    } else {
      const { slice, cursor } = nextSlice(marketauxUnits(), st.cursor, allowed);
      const outcomes = [];
      let got = [];
      let calls = 0;
      for (const cc of slice) {
        const r = await fetchMarketauxCountry(cc, { now }); // eslint-disable-line no-await-in-loop
        calls += r.calls;
        outcomes.push({ status: statusOf(r), unit: cc, detail: r.error });
        if (r.error) {
          if (/usage_limit|rate_limit|invalid_api_token|not_configured/.test(r.error)) break;
          continue;
        }
        batches.push(r.articles);
        got = got.concat(r.articles);
      }
      const failed = outcomes.filter((o) => !OK_STATUSES.has(o.status));
      record(
        'marketaux',
        {
          status: providerStatus(outcomes),
          articles: got,
          calls,
          detail:
            failed
              .map((o) => `${o.unit} ${o.detail}`)
              .slice(0, 2)
              .join('; ') || null,
        },
        { cursor },
      );
    }
  }

  /* ── Finnhub: company news for city-headquartered US listings ── */
  if (enabled.has('finnhub')) {
    const st = states.finnhub || {};
    const { slice, cursor } = nextSlice(finnhubTickers(), st.cursor, FINNHUB_CALLS_PER_RUN);
    const outcomes = [];
    let got = [];
    let calls = 0;
    for (const t of slice) {
      const r = await fetchFinnhubCompany(t.ticker, { now }); // eslint-disable-line no-await-in-loop
      calls += r.calls;
      outcomes.push({ status: statusOf(r), unit: t.ticker, detail: r.error });
      if (r.error) {
        if (/rate_limited|not_configured/.test(r.error)) break;
        continue;
      }
      batches.push(r.articles);
      got = got.concat(r.articles);
    }
    const failed = outcomes.filter((o) => !OK_STATUSES.has(o.status));
    record(
      'finnhub',
      {
        status: providerStatus(outcomes),
        articles: got,
        calls,
        detail:
          failed
            .map((o) => `${o.unit} ${o.detail}`)
            .slice(0, 2)
            .join('; ') || null,
      },
      { cursor },
    );
  }

  /* ── Official central-bank feeds: each at most hourly ── */
  if (enabled.has('rss')) {
    for (const feed of OFFICIAL_FEEDS) {
      const key = `rss:${feed.id}`;
      const last = states[key]?.last_run_at ? new Date(states[key].last_run_at).getTime() : 0;
      if (now.getTime() - last < RSS_MIN_INTERVAL_MS) continue;
      const r = await fetchOfficialFeed(feed, { now }); // eslint-disable-line no-await-in-loop
      record(key, {
        status: statusOf(r),
        articles: r.articles,
        calls: r.calls,
        detail: r.error || null,
      });
      if (!r.error) batches.push(r.articles);
    }
  }

  /* ── Massive / Alpha Vantage records already in Ezana's cache (no outside call) ── */
  if (enabled.has('news_cache')) {
    const sinceIso = new Date(now.getTime() - 2 * 3600000).toISOString();
    const r = await readNewsCache(admin, { sinceIso, now });
    record('news_cache', {
      status: r.error ? 'db_failure' : r.articles.length ? 'ok' : 'empty',
      articles: r.articles,
      detail: r.error || null,
    });
    if (!r.error) batches.push(r.articles);
  }

  /* ── Dedupe across providers, classify against every city ── */
  const fetched = batches.reduce((n, b) => n + b.length, 0);
  const unique = dedupeArticles(batches.flat());
  const items = [];
  const gdeltUnplaced = [];
  for (const article of unique) {
    const matches = classifyForAllCities(article, { now: now.getTime() });
    if (!matches.length) {
      /* Kept for diagnosis: GDELT matches the body, so many hits carry no headline evidence. */
      if (article.sourceProvider === 'gdelt' && gdeltUnplaced.length < 12)
        gdeltUnplaced.push(article.title);
      continue;
    }
    article.financialTopics = [...new Set(matches.flatMap((m) => m.topics))];
    items.push({ article, matches });
  }

  let stored = { newMatches: [], stored: 0 };
  let storeError = null;
  try {
    stored = await storeMatched(admin, items);
  } catch (e) {
    if (isMissingTable(e)) return { ok: false, reason: 'not_provisioned', detail: e.message };
    storeError = e.message;
  }

  for (const [provider, patch] of Object.entries(health)) {
    await writeProviderState(admin, provider, patch); // eslint-disable-line no-await-in-loop
  }

  /* Matches stored by an older classifier version are re-run under the current rules. */
  let reclassified = null;
  if (!storeError) {
    try {
      reclassified = await reclassifyStale(admin, { now: now.getTime() });
    } catch (e) {
      reclassified = { error: e.message };
    }
  }

  let evicted = null;
  if (now.getUTCMinutes() < 15 && now.getUTCHours() === 3) {
    const { data } = await admin.rpc('evict_old_city_news');
    evicted = data ?? null;
  }

  let alerts = { sent: 0 };
  if (deliver && !storeError) {
    try {
      alerts = await deliverBreaking(admin, stored.newMatches, { now: now.getTime() });
    } catch (e) {
      alerts = { sent: 0, error: e.message };
    }
  }

  const errors = Object.entries(statuses)
    .filter(([, s]) => !OK_STATUSES.has(s))
    .map(([p, s]) => `${p}:${s}`);
  if (storeError) errors.push(`store:db_failure ${storeError.slice(0, 120)}`);

  const matchCount = items.reduce((n, i) => n + i.matches.length, 0);
  return {
    ok: !storeError,
    classifier: CLASSIFIER_VERSION,
    rowsRead: fetched,
    rowsWritten: storeError ? 0 : matchCount,
    unique: unique.length,
    matchedArticles: items.length,
    newMatches: stored.newMatches.length,
    citiesTouched: storeError
      ? []
      : [...new Set(items.flatMap((i) => i.matches.map((m) => m.cityId)))],
    alerts,
    reclassified,
    evicted,
    errors,
    statuses,
    gdelt: gdeltRun,
    gdeltUnplaced,
  };
}
