/**
 * City news provider adapters (Dec 4 2026). Server only.
 *
 * Every adapter returns { articles, error?, calls } and never throws. Each request has a
 * timeout; a 429/503 honours Retry-After up to 10 s for one retry, otherwise the adapter stops
 * and reports the error so the run records it and the next run backs off. No adapter calls a
 * paid tier: Marketaux and Finnhub use the keys already configured, inside the budgets set in
 * queries.js, and nothing falls back to another paid source.
 */
import { XMLParser } from 'fast-xml-parser';
import { getMarketauxToken } from '@/lib/marketaux/client';
import {
  normalizeGdelt,
  normalizeMarketaux,
  normalizeFinnhub,
  normalizeRssItem,
  normalizeCacheRow,
} from './normalize.js';
import { gdeltUrl, marketauxSearch } from './queries.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'EzanaFinance/1.0 (+https://ezana.world; city news)';

function retryAfterMs(res) {
  const h = res?.headers?.get?.('retry-after');
  if (!h) return null;
  const s = Number(h);
  if (Number.isFinite(s)) return s * 1000;
  const at = Date.parse(h);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : null;
}

/** GET with a timeout and at most one retry (429/503 with a short Retry-After, or a timeout). */
export async function getText(url, { timeoutMs = 10000, headers = {}, fetchImpl = fetch } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': UA, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      });
      if (res.status === 429 || res.status === 503) {
        const wait = retryAfterMs(res);
        if (attempt === 0 && wait != null && wait <= 10000) {
          await sleep(wait);
          continue;
        }
        return {
          ok: false,
          status: res.status,
          error: res.status === 429 ? 'rate_limited' : 'unavailable',
        };
      }
      const text = await res.text();
      return { ok: res.ok, status: res.status, text, error: res.ok ? null : `http_${res.status}` };
    } catch (e) {
      /* GDELT in particular drops connections now and then (the macro sync retries it too):
         any network error gets one retry after a short pause. */
      if (attempt === 0) {
        await sleep(2000);
        continue;
      }
      const cause = e?.cause?.code || e?.cause?.name || null;
      return {
        ok: false,
        status: 0,
        error:
          e?.name === 'TimeoutError' ? 'timeout' : cause ? `fetch_failed:${cause}` : 'fetch_failed',
      };
    }
  }
  return { ok: false, status: 0, error: 'fetch_failed' };
}

/* ── GDELT ─────────────────────────────────────────────────────────────── */

/**
 * Parse a GDELT ArtList body into { articles, status }.
 * Observed live (Dec 4 2026): a throttle is plain text "Please limit requests to one every 5
 * seconds ..." (HTTP 429, and HTTP 200 on some paths); a query GDELT cannot run is plain text
 * too; a search with no hits is `{}` or an empty `articles` array, which is a successful empty
 * result, not a failure.
 */
export function parseGdeltArtList(text) {
  const body = String(text || '').trim();
  let json;
  try {
    json = JSON.parse(body);
  } catch {
    if (/limit requests|one every \d+ seconds|too many requests/i.test(body)) {
      return { articles: [], status: 'rate_limited', error: 'rate_limited' };
    }
    if (
      /query|keyword|phrase|too short|too long|invalid|illegal|parenthes/i.test(body) &&
      body.length < 600
    ) {
      return {
        articles: [],
        status: 'invalid_query',
        error: `invalid_query: ${body.slice(0, 120)}`,
      };
    }
    return { articles: [], status: 'invalid_response', error: 'invalid_response' };
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return { articles: [], status: 'invalid_response', error: 'invalid_response' };
  }
  const list = Array.isArray(json.articles) ? json.articles : [];
  return { articles: list, status: list.length ? 'ok' : 'empty' };
}

export async function fetchGdelt(
  query,
  { timespan = '1d', now, fetchImpl, timeoutMs = 20000, maxRecords } = {},
) {
  const r = await getText(gdeltUrl(query, { timespan, maxRecords }), { fetchImpl, timeoutMs });
  if (!r.ok) {
    if (r.status === 429 || r.error === 'rate_limited') {
      return { articles: [], status: 'rate_limited', error: 'rate_limited', calls: 1 };
    }
    /* GDELT sometimes answers its throttle with a non-2xx and the same text. */
    if (r.text && /limit requests/i.test(r.text)) {
      return { articles: [], status: 'rate_limited', error: 'rate_limited', calls: 1 };
    }
    return { articles: [], status: 'provider_error', error: r.error, calls: 1 };
  }
  const parsed = parseGdeltArtList(r.text);
  const articles = parsed.articles
    .filter((a) => a && typeof a === 'object' && (!a.language || /english/i.test(a.language)))
    .map((a) => normalizeGdelt(a, { now }))
    .filter(Boolean);
  return {
    articles,
    status: parsed.status,
    error: parsed.error || null,
    calls: 1,
    raw: parsed.articles.length,
  };
}

/* ── Marketaux ─────────────────────────────────────────────────────────── */

export async function fetchMarketauxCountry(countryCode, { now, fetchImpl } = {}) {
  const token = getMarketauxToken();
  if (!token) return { articles: [], error: 'not_configured', calls: 0 };
  const p = new URLSearchParams({
    api_token: token,
    language: 'en',
    countries: countryCode.toLowerCase(),
    search: marketauxSearch(countryCode),
    filter_entities: 'true',
    group_similar: 'true',
    sort: 'published_at',
    limit: '50',
  });
  const r = await getText(`https://api.marketaux.com/v1/news/all?${p}`, {
    fetchImpl,
    headers: { Accept: 'application/json' },
  });
  if (!r.ok) {
    const code =
      r.status === 402 ? 'usage_limit_reached' : r.status === 401 ? 'invalid_api_token' : r.error;
    return { articles: [], error: code, calls: 1 };
  }
  let json = null;
  try {
    json = JSON.parse(r.text);
  } catch {
    return { articles: [], error: 'bad_response', calls: 1 };
  }
  if (json?.error) return { articles: [], error: json.error.code || 'provider_error', calls: 1 };
  const articles = (json?.data || []).map((a) => normalizeMarketaux(a, { now })).filter(Boolean);
  return { articles, calls: 1 };
}

/* ── Finnhub ───────────────────────────────────────────────────────────── */

export async function fetchFinnhubCompany(ticker, { now, fetchImpl } = {}) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return { articles: [], error: 'not_configured', calls: 0 };
  const to = new Date(now || Date.now());
  const from = new Date(to.getTime() - 3 * 86400000);
  const d = (x) => x.toISOString().slice(0, 10);
  const url = `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(ticker)}&from=${d(from)}&to=${d(to)}&token=${encodeURIComponent(key)}`;
  const r = await getText(url, { fetchImpl });
  if (!r.ok) return { articles: [], error: r.error, calls: 1 };
  let list = [];
  try {
    list = JSON.parse(r.text);
  } catch {
    return { articles: [], error: 'bad_response', calls: 1 };
  }
  const articles = (Array.isArray(list) ? list : [])
    .slice(0, 20)
    .map((a) => normalizeFinnhub(a, { now }, { ticker }))
    .filter(Boolean);
  return { articles, calls: 1 };
}

/* ── Official RSS ──────────────────────────────────────────────────────── */

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
});
const textVal = (v) =>
  v == null ? null : typeof v === 'object' ? (v['#text'] ?? null) : String(v);

/** RSS 2.0 or RSS 1.0 (RDF) body -> [{ title, link, date, description, guid }]. */
export function parseRss(text) {
  let doc;
  try {
    doc = xml.parse(String(text || ''));
  } catch {
    return [];
  }
  const root = doc?.rss?.channel || doc?.RDF || doc?.feed || null;
  if (!root) return [];
  const items = root.item || root.entry || [];
  return (Array.isArray(items) ? items : [items]).map((it) => ({
    title: textVal(it.title)?.trim() || null,
    link: (textVal(it.link) || it.link?.['@_href'] || it['@_about'] || '').trim() || null,
    date: textVal(it.pubDate) || textVal(it.date) || textVal(it.updated) || null,
    description: textVal(it.description) || null,
    guid: textVal(it.guid) || null,
  }));
}

export async function fetchOfficialFeed(feed, { now, fetchImpl } = {}) {
  const r = await getText(feed.url, {
    fetchImpl,
    headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
  });
  if (!r.ok) return { articles: [], error: r.error, calls: 1 };
  const skip = feed.skipLinkPattern ? new RegExp(feed.skipLinkPattern, 'i') : null;
  const articles = parseRss(r.text)
    .slice(0, 30)
    .filter((it) => it.link && !(skip && skip.test(it.link)))
    .map((it) => normalizeRssItem(it, feed, { now }))
    .filter(Boolean);
  return { articles, calls: 1 };
}

/* ── Ezana's own news cache (no outside call) ──────────────────────────── */

export async function readNewsCache(admin, { sinceIso, now, limit = 400 } = {}) {
  const { data, error } = await admin
    .from('news_articles_cache')
    .select(
      'id, title, description, article_url, image_url, publisher_name, publisher_homepage, tickers, published_utc',
    )
    .gte('published_utc', sinceIso)
    .order('published_utc', { ascending: false })
    .limit(limit);
  if (error) return { articles: [], error: error.message, calls: 0 };
  return {
    articles: (data || []).map((r) => normalizeCacheRow(r, { now })).filter(Boolean),
    calls: 0,
  };
}
