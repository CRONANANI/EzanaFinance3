/**
 * Drawer payload for one city (Dec 4 2026).
 *
 * Normal path: stored matches written by the ingestion cron. A drawer open never calls GDELT,
 * Marketaux or Finnhub; GDELT is queried only by the scheduled ingest and its results are
 * shared by every visitor and follower. If the tables are missing (a fresh environment), the
 * fallback reads only the country's official central-bank feeds.
 */
import { CITIES, getCityById } from '@/config/cityNewsSources';
import { feedsForCountry } from '@/config/cityNewsFeeds';
import { classifyArticle, RELATIONSHIP_LABELS, TOPIC_LABELS } from './classify.js';
import { dedupeArticles, displayTime } from './normalize.js';
import { fetchOfficialFeed } from './providers.js';
import { readCityNews, readProviderStates, isMissingTable } from './store.js';

export const STALE_AFTER_MS = 3 * 3600000;

export const ATTRIBUTION = {
  gdelt: { label: 'GDELT Project', url: 'https://www.gdeltproject.org/' },
  marketaux: { label: 'Marketaux', url: 'https://www.marketaux.com/' },
  finnhub: { label: 'Finnhub', url: 'https://finnhub.io/' },
  massive: { label: 'Massive', url: 'https://massive.com/' },
  alphavantage: { label: 'Alpha Vantage', url: 'https://www.alphavantage.co/' },
};

export function cityMeta(cityId) {
  const c = getCityById(cityId);
  if (!c) return null;
  return {
    id: c.id,
    name: c.name,
    country: c.country,
    countryCode: c.countryCode,
    region: c.region,
    exchange: c.exchange,
  };
}

function attributionFor(sections) {
  const seen = new Map();
  for (const list of Object.values(sections)) {
    for (const a of list) {
      const p = String(a.provider || '');
      if (p.startsWith('rss:')) {
        if (a.publisher && a.publisherUrl)
          seen.set(p, { label: a.publisher, url: a.publisherUrl, official: true });
      } else if (ATTRIBUTION[p]) seen.set(p, ATTRIBUTION[p]);
    }
  }
  return [...seen.values()];
}

/** Fallback when the tables are missing: official feeds only. Exported for tests. */
export async function liveCityNews(cityId, { now = new Date(), fetchImpl } = {}) {
  const city = CITIES[cityId];
  const results = [];
  const errors = [];
  for (const feed of feedsForCountry(city.countryCode)) {
    // eslint-disable-next-line no-await-in-loop
    const r = await fetchOfficialFeed(feed, { now, fetchImpl });
    if (r.error) errors.push(`${feed.id} ${r.error}`);
    results.push(...r.articles);
  }
  const since = now.getTime() - 7 * 86400000;
  const sections = { city: [], regional: [], company: [] };
  for (const a of dedupeArticles(results)) {
    const t = displayTime(a);
    if (t.at && new Date(t.at).getTime() < since) continue;
    const m = classifyArticle(a, cityId, { now: now.getTime() });
    if (!m) continue;
    sections[m.relationship].push({
      id: a.id,
      url: a.canonicalUrl,
      title: a.title,
      description: a.description,
      publisher: a.publisher,
      publisherUrl: a.publisherUrl,
      publishedAt: a.publishedAt,
      seenAt: a.seenAt,
      time: t.at,
      timeKind: t.kind,
      provider: a.sourceProvider,
      official: a.official,
      relationship: m.relationship,
      topic: m.topic,
      topics: m.topics,
      score: m.score,
      reason: m.reason,
    });
  }
  for (const k of Object.keys(sections)) {
    sections[k].sort((x, y) => String(y.time || '').localeCompare(String(x.time || '')));
    sections[k] = sections[k].slice(0, 20);
  }
  return { sections, errors };
}

export async function cityNewsPayload(admin, cityId, { now = new Date() } = {}) {
  const city = cityMeta(cityId);
  const sources = getCityById(cityId)?.sources || [];
  const base = {
    city,
    sources,
    labels: { relationships: RELATIONSHIP_LABELS, topics: TOPIC_LABELS },
  };

  let stored = admin ? await readCityNews(admin, cityId) : { error: { code: '42P01' } };
  if (stored.error && !isMissingTable(stored.error)) {
    return {
      ...base,
      mode: 'error',
      sections: { city: [], regional: [], company: [] },
      coverage: null,
      attribution: [],
      error: 'News is unavailable right now.',
    };
  }

  if (stored.error) {
    const live = await liveCityNews(cityId, { now });
    return {
      ...base,
      mode: 'live',
      sections: live.sections,
      coverage: {
        updatedAt: now.toISOString(),
        stale: false,
        degraded: live.errors.length ? live.errors : null,
      },
      attribution: attributionFor(live.sections),
    };
  }

  const { states } = await readProviderStates(admin);
  const coverage = coverageFrom(states || {}, now);
  const attribution = attributionFor(stored.sections);
  /* GDELT is the discovery layer for every city: always credited while it is in use. */
  if (states?.gdelt && !attribution.some((a) => a.label === ATTRIBUTION.gdelt.label)) {
    attribution.unshift(ATTRIBUTION.gdelt);
  }
  return { ...base, mode: 'stored', sections: stored.sections, coverage, attribution };
}

/**
 * Freshness and source health for the drawer.
 *   updatedAt    the latest successful provider run
 *   stale        no successful run within STALE_AFTER_MS
 *   unavailable  every provider that ran in the last hour failed (sources are down, not empty)
 *   gdelt        GDELT's own state: ok | empty | partial | cooldown | rate_limited | error
 */
export function coverageFrom(states, now = new Date()) {
  const list = Object.entries(states);
  const successes = list
    .map(([, s]) => s.last_success_at)
    .filter(Boolean)
    .sort();
  const updatedAt = successes.at(-1) || null;
  const stale = !updatedAt || now.getTime() - new Date(updatedAt).getTime() > STALE_AFTER_MS;
  const recent = list.filter(
    ([, s]) => s.last_run_at && now.getTime() - new Date(s.last_run_at).getTime() < 3600000,
  );
  const unavailable =
    recent.length > 0 && recent.every(([, s]) => (s.consecutive_failures || 0) > 0);
  const g = states.gdelt;
  let gdelt = null;
  if (g) {
    const err = String(g.last_error || '');
    gdelt = /rate_limited/.test(err)
      ? 'cooldown'
      : err.startsWith('partial')
        ? 'partial'
        : err
          ? 'error'
          : (g.last_count || 0) > 0
            ? 'ok'
            : 'empty';
  }
  return { updatedAt, stale, unavailable, gdelt };
}
