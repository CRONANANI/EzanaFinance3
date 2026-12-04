/**
 * Supabase reads and writes for the city news engine (Dec 4 2026). Server only; every caller
 * passes the service-role client from getAdminClient() (ingestion, notifications, the public
 * read route) or a user client (subscriptions, under RLS).
 */
import { OFFICIAL_FEEDS } from '@/config/cityNewsFeeds';
import { RELATIONSHIP_RANK, classifyForAllCities, CLASSIFIER_VERSION } from './classify.js';
import { displayTime } from './normalize.js';

export const MISSING_TABLE = new Set(['42P01', 'PGRST205', 'PGRST202']);
export const isMissingTable = (error) =>
  !!error &&
  (MISSING_TABLE.has(error.code) || /does not exist|schema cache/i.test(error.message || ''));

const toArticleRow = (a) => ({
  id: a.id,
  canonical_url: a.canonicalUrl,
  original_source_url: a.originalSourceUrl,
  title: a.title,
  description: a.description,
  publisher: a.publisher,
  publisher_url: a.publisherUrl,
  published_at: a.publishedAt,
  seen_at: a.seenAt,
  discovered_at: a.discoveredAt,
  source_provider: a.sourceProvider,
  provider_ids: a.providerIds || {},
  language: a.language,
  image_url: a.imageUrl,
  tickers: a.tickers || [],
  financial_topics: a.financialTopics || [],
  source_rights: a.sourceRights,
  official: !!a.official,
  updated_at: new Date().toISOString(),
});

/**
 * Store articles and their matches. Existing articles keep their first discovered_at (we only
 * insert new ids, then update mutable fields), matches upsert on (article_id, city_id).
 * Returns the matches that are new this run (used for breaking alerts).
 */
export async function storeMatched(admin, items) {
  if (!items.length) return { newMatches: [], stored: 0 };
  const articles = items.map((i) => i.article);
  const ids = articles.map((a) => a.id);

  const { data: existing, error: exErr } = await admin
    .from('market_city_news_articles')
    .select('id')
    .in('id', ids);
  if (exErr) throw Object.assign(new Error(exErr.message), { code: exErr.code });
  const known = new Set((existing || []).map((r) => r.id));

  /* Two batches so every batch has one column set: new rows carry discovered_at, rows already
     stored keep the time Ezana first saw them. */
  const all = articles.map(toArticleRow);
  const fresh = all.filter((r) => !known.has(r.id));
  const seen = all.filter((r) => known.has(r.id)).map(({ discovered_at: _d, ...rest }) => rest);
  for (const batch of [fresh, seen]) {
    for (let i = 0; i < batch.length; i += 200) {
      // eslint-disable-next-line no-await-in-loop
      const { error } = await admin
        .from('market_city_news_articles')
        .upsert(batch.slice(i, i + 200), { onConflict: 'id' });
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
    }
  }

  const matchRows = [];
  for (const { article, matches } of items) {
    const at = displayTime(article).at;
    for (const m of matches) {
      matchRows.push({
        article_id: article.id,
        city_id: m.cityId,
        relationship: m.relationship,
        topic: m.topic,
        topics: m.topics,
        score: m.score,
        evidence: m.evidence,
        reason: m.reason,
        classifier_version: m.version,
        article_time: at,
        updated_at: new Date().toISOString(),
      });
    }
  }

  const { data: prior } = await admin
    .from('market_city_news_matches')
    .select('article_id, city_id')
    .in('article_id', ids);
  const priorKeys = new Set((prior || []).map((r) => `${r.article_id}|${r.city_id}`));

  for (let i = 0; i < matchRows.length; i += 300) {
    // eslint-disable-next-line no-await-in-loop
    const { error } = await admin
      .from('market_city_news_matches')
      .upsert(matchRows.slice(i, i + 300), { onConflict: 'article_id,city_id' });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
  }

  const byId = new Map(articles.map((a) => [a.id, a]));
  const newMatches = matchRows
    .filter((r) => !priorKeys.has(`${r.article_id}|${r.city_id}`))
    .map((r) => ({ ...r, article: byId.get(r.article_id) }));
  return { newMatches, stored: articles.length };
}

/* ── provider state ────────────────────────────────────────────────────── */

export async function readProviderStates(admin) {
  const { data, error } = await admin.from('market_city_news_provider_state').select('*');
  if (error) return { states: {}, error };
  return { states: Object.fromEntries((data || []).map((r) => [r.provider, r])) };
}

export async function writeProviderState(admin, provider, patch) {
  const { error } = await admin
    .from('market_city_news_provider_state')
    .upsert(
      { provider, ...patch, updated_at: new Date().toISOString() },
      { onConflict: 'provider' },
    );
  if (error) console.warn('[city-news] provider state', provider, error.message);
}

/* ── reads for the drawer ──────────────────────────────────────────────── */

const ARTICLE_COLS =
  'id, canonical_url, title, description, publisher, publisher_url, published_at, seen_at, source_provider, official, tickers';

export function shapeForClient(m, a) {
  const t = displayTime({ publishedAt: a.published_at, seenAt: a.seen_at });
  return {
    id: a.id,
    url: a.canonical_url,
    title: a.title,
    description: a.description,
    publisher: a.publisher,
    publisherUrl: a.publisher_url,
    publishedAt: a.published_at,
    seenAt: a.seen_at,
    time: t.at,
    timeKind: t.kind,
    provider: a.source_provider,
    official: !!a.official,
    relationship: m.relationship,
    topic: m.topic,
    topics: m.topics || [m.topic],
    score: m.score,
    reason: m.reason,
  };
}

/** Matches for one city in the last `days` days, grouped by relationship. */
export async function readCityNews(admin, cityId, { days = 7, perSection = 20 } = {}) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const { data, error } = await admin
    .from('market_city_news_matches')
    .select(
      `relationship, topic, topics, score, reason, article_time, market_city_news_articles!inner(${ARTICLE_COLS})`,
    )
    .eq('city_id', cityId)
    .gte('article_time', since)
    .order('article_time', { ascending: false })
    .limit(200);
  if (error) return { error };
  const sections = { city: [], regional: [], company: [] };
  for (const row of data || []) {
    const a = row.market_city_news_articles;
    if (!a?.canonical_url) continue;
    const list = sections[row.relationship];
    if (list && list.length < perSection) list.push(shapeForClient(row, a));
  }
  return { sections };
}

export function sortForDigest(rows) {
  return [...rows].sort(
    (a, b) =>
      RELATIONSHIP_RANK[a.relationship] - RELATIONSHIP_RANK[b.relationship] ||
      b.score - a.score ||
      String(b.time || '').localeCompare(String(a.time || '')),
  );
}

const OFFICIAL_COUNTRIES = Object.fromEntries(
  OFFICIAL_FEEDS.map((f) => [`rss:${f.id}`, f.countries]),
);

/**
 * Re-run the current classifier over articles whose stored matches came from an older version.
 * Matches that no longer hold are deleted, the rest are rewritten with the new evidence. Bounded
 * per run; no provider call. Returns { articles, removed, rewritten }.
 */
export async function reclassifyStale(admin, { limit = 300, now = Date.now() } = {}) {
  const { data: stale, error } = await admin
    .from('market_city_news_matches')
    .select('article_id')
    .neq('classifier_version', CLASSIFIER_VERSION)
    .limit(limit * 4);
  if (error || !stale?.length) return { articles: 0, removed: 0, rewritten: 0 };
  const ids = [...new Set(stale.map((r) => r.article_id))].slice(0, limit);
  const { data: rows } = await admin
    .from('market_city_news_articles')
    .select(
      'id, canonical_url, title, description, publisher, published_at, seen_at, tickers, official, source_provider',
    )
    .in('id', ids);
  let removed = 0;
  let rewritten = 0;
  for (const r of rows || []) {
    const article = {
      id: r.id,
      canonicalUrl: r.canonical_url,
      title: r.title,
      description: r.description,
      publisher: r.publisher,
      publishedAt: r.published_at,
      seenAt: r.seen_at,
      tickers: r.tickers || [],
      official: !!r.official,
      officialCountries: OFFICIAL_COUNTRIES[r.source_provider] || [],
    };
    const matches = classifyForAllCities(article, { now });
    const keep = new Set(matches.map((m) => m.cityId));
    // eslint-disable-next-line no-await-in-loop
    const { data: del } = await admin
      .from('market_city_news_matches')
      .delete()
      .eq('article_id', r.id)
      .select('city_id');
    removed += (del || []).filter((d) => !keep.has(d.city_id)).length;
    if (!matches.length) continue;
    const at = displayTime(article).at;
    // eslint-disable-next-line no-await-in-loop
    const { error: upErr } = await admin.from('market_city_news_matches').upsert(
      matches.map((m) => ({
        article_id: r.id,
        city_id: m.cityId,
        relationship: m.relationship,
        topic: m.topic,
        topics: m.topics,
        score: m.score,
        evidence: m.evidence,
        reason: m.reason,
        classifier_version: m.version,
        article_time: at,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: 'article_id,city_id' },
    );
    if (!upErr) rewritten += matches.length;
  }
  return { articles: (rows || []).length, removed, rewritten };
}
