/**
 * City news ingestion run (Dec 4 2026). Called by /api/cron/city-news-ingest every 15 minutes.
 *
 *   1. pick a bounded slice of work per provider (rotation cursor + daily budget)
 *   2. fetch within rate limits (GDELT one request per 6 s, sequential)
 *   3. normalize, validate (https URL + title), dedupe by canonical URL / publisher+headline
 *   4. classify against the registered cities (bounded to the countries the unit covers)
 *   5. store articles that matched at least one city, and their matches
 *   6. record provider health; send breaking alerts for matches new in this run
 *
 * Idempotent: re-running stores the same ids and upserts the same matches; alerts are claimed
 * per user and article in notification_delivery_log, so a re-run never re-sends.
 */
import { CITIES } from '@/config/cityNewsSources';
import { OFFICIAL_FEEDS } from '@/config/cityNewsFeeds';
import { classifyForAllCities, classifyForCountries, CLASSIFIER_VERSION } from './classify.js';
import { dedupeArticles } from './normalize.js';
import {
  GDELT_SPACING_MS,
  GDELT_UNITS_PER_RUN,
  MARKETAUX_CALLS_PER_RUN,
  MARKETAUX_DEFAULT_DAILY_CALLS,
  FINNHUB_CALLS_PER_RUN,
  RSS_MIN_INTERVAL_MS,
  buildGdeltQuery,
  callsAllowed,
  finnhubTickers,
  gdeltUnits,
  marketauxUnits,
  nextSlice,
} from './queries.js';
import {
  fetchGdelt,
  fetchMarketauxCountry,
  fetchFinnhubCompany,
  fetchOfficialFeed,
  readNewsCache,
} from './providers.js';
import { readProviderStates, storeMatched, writeProviderState, isMissingTable } from './store.js';
import { deliverBreaking } from './notify.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function enabledProviders(env = process.env) {
  const raw = String(env.CITY_NEWS_PROVIDERS || 'gdelt,marketaux,finnhub,rss,news_cache');
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

const cityCountry = (id) => CITIES[id]?.countryCode;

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

  /* batches: [{ articles, countries|null }] -> classification scope */
  const batches = [];
  const health = {};
  const record = (provider, r, extra = {}) => {
    const prev = states[provider] || {};
    const sameDay = String(prev.day || '') === today;
    const calls = (sameDay ? prev.calls_today || 0 : 0) + (r.calls || 0);
    const failed = !!r.error && !(r.articles || []).length;
    health[provider] = {
      day: today,
      calls_today: calls,
      last_run_at: now.toISOString(),
      last_count: (r.articles || []).length,
      ...(failed
        ? {
            last_error: String(r.error).slice(0, 200),
            last_error_at: now.toISOString(),
            consecutive_failures: (prev.consecutive_failures || 0) + 1,
          }
        : {
            last_success_at: now.toISOString(),
            consecutive_failures: 0,
            last_error: r.error ? String(r.error).slice(0, 200) : null,
          }),
      ...extra,
    };
  };

  /* GDELT: free, keyless, attribution required. Sequential, spaced, stops on throttle. */
  if (enabled.has('gdelt')) {
    const units = gdeltUnits();
    const { slice, cursor } = nextSlice(units, states.gdelt?.cursor, GDELT_UNITS_PER_RUN);
    let calls = 0;
    let got = [];
    let error = null;
    for (let i = 0; i < slice.length; i++) {
      const u = slice[i];
      const q = buildGdeltQuery(u);
      if (!q) continue;
      if (i > 0) await sleep(GDELT_SPACING_MS); // eslint-disable-line no-await-in-loop
      const r = await fetchGdelt(q, { now }); // eslint-disable-line no-await-in-loop
      calls += r.calls;
      if (r.error) {
        error = `${u.kind}:${u.id} ${r.error}`;
        if (r.error === 'rate_limited') break;
        continue;
      }
      const countries = u.kind === 'city' ? [cityCountry(u.id)] : [u.id];
      batches.push({ articles: r.articles, countries });
      got = got.concat(r.articles);
    }
    record('gdelt', { articles: got, calls, error }, { cursor });
    log('gdelt', { units: slice.length, articles: got.length, error });
  }

  /* Marketaux: shared free quota, small daily slice for city news. */
  if (enabled.has('marketaux')) {
    const budget =
      Number(process.env.CITY_NEWS_MARKETAUX_DAILY_CALLS) || MARKETAUX_DEFAULT_DAILY_CALLS;
    const st = states.marketaux || {};
    const allowed = callsAllowed(
      { day: String(st.day || ''), callsToday: st.calls_today },
      { today, dailyBudget: budget, perRun: MARKETAUX_CALLS_PER_RUN },
    );
    const { slice, cursor } = nextSlice(marketauxUnits(), st.cursor, allowed);
    let calls = 0;
    let got = [];
    let error = null;
    for (const cc of slice) {
      const r = await fetchMarketauxCountry(cc, { now }); // eslint-disable-line no-await-in-loop
      calls += r.calls;
      if (r.error) {
        error = `${cc} ${r.error}`;
        if (/usage_limit|rate_limit|invalid_api_token|not_configured/.test(r.error)) break;
        continue;
      }
      batches.push({ articles: r.articles, countries: [cc] });
      got = got.concat(r.articles);
    }
    record(
      'marketaux',
      { articles: got, calls, error },
      { cursor: slice.length ? cursor : st.cursor || 0 },
    );
    log('marketaux', { calls, articles: got.length, error, allowed });
  }

  /* Finnhub: company news for city-headquartered US listings. */
  if (enabled.has('finnhub')) {
    const st = states.finnhub || {};
    const { slice, cursor } = nextSlice(finnhubTickers(), st.cursor, FINNHUB_CALLS_PER_RUN);
    let calls = 0;
    let got = [];
    let error = null;
    for (const t of slice) {
      const r = await fetchFinnhubCompany(t.ticker, { now }); // eslint-disable-line no-await-in-loop
      calls += r.calls;
      if (r.error) {
        error = `${t.ticker} ${r.error}`;
        if (/rate_limited|not_configured/.test(r.error)) break;
        continue;
      }
      batches.push({ articles: r.articles, countries: [cityCountry(t.cityId)] });
      got = got.concat(r.articles);
    }
    record('finnhub', { articles: got, calls, error }, { cursor });
    log('finnhub', { calls, articles: got.length, error });
  }

  /* Official central-bank feeds: each at most hourly. */
  if (enabled.has('rss')) {
    for (const feed of OFFICIAL_FEEDS) {
      const key = `rss:${feed.id}`;
      const last = states[key]?.last_run_at ? new Date(states[key].last_run_at).getTime() : 0;
      if (now.getTime() - last < RSS_MIN_INTERVAL_MS) continue;
      const r = await fetchOfficialFeed(feed, { now }); // eslint-disable-line no-await-in-loop
      record(key, r);
      if (!r.error) batches.push({ articles: r.articles, countries: feed.countries });
      log(key, { articles: r.articles.length, error: r.error || null });
    }
  }

  /* Massive / Alpha Vantage records already in Ezana's cache. */
  if (enabled.has('news_cache')) {
    const sinceIso = new Date(now.getTime() - 2 * 3600000).toISOString();
    const r = await readNewsCache(admin, { sinceIso, now });
    record('news_cache', r);
    if (!r.error) batches.push({ articles: r.articles, countries: null });
    log('news_cache', { articles: r.articles.length, error: r.error || null });
  }

  /* Normalize/dedupe across all providers, then classify within each batch's scope. */
  const scope = new Map();
  for (const b of batches) {
    for (const a of b.articles) {
      const prev = scope.get(a.id);
      if (b.countries == null || prev === null) scope.set(a.id, null);
      else scope.set(a.id, [...new Set([...(prev || []), ...b.countries])]);
    }
  }
  const unique = dedupeArticles(batches.flatMap((b) => b.articles));
  const items = [];
  for (const article of unique) {
    const countries = scope.has(article.id) ? scope.get(article.id) : null;
    const matches = countries
      ? classifyForCountries(article, countries, { now: now.getTime() })
      : classifyForAllCities(article, { now: now.getTime() });
    if (!matches.length) continue;
    article.financialTopics = [...new Set(matches.flatMap((m) => m.topics))];
    items.push({ article, matches });
  }

  let stored = { newMatches: [], stored: 0 };
  let storeError = null;
  try {
    stored = await storeMatched(admin, items);
  } catch (e) {
    storeError = e.message;
    if (isMissingTable(e)) {
      return { ok: false, reason: 'not_provisioned', detail: e.message };
    }
  }

  for (const [provider, patch] of Object.entries(health)) {
    await writeProviderState(admin, provider, patch); // eslint-disable-line no-await-in-loop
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

  return {
    ok: !storeError,
    classifier: CLASSIFIER_VERSION,
    fetched: batches.reduce((n, b) => n + b.articles.length, 0),
    unique: unique.length,
    matchedArticles: items.length,
    matches: items.reduce((n, i) => n + i.matches.length, 0),
    newMatches: stored.newMatches.length,
    alerts,
    evicted,
    storeError,
    providers: Object.fromEntries(
      Object.entries(health).map(([k, v]) => [
        k,
        { count: v.last_count, error: v.last_error || null, calls_today: v.calls_today },
      ]),
    ),
  };
}
