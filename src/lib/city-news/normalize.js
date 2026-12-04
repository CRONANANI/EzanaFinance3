/**
 * City news article model and provider normalizers (Dec 4 2026).
 *
 * One shape for every provider:
 *   { id, canonicalUrl, title, description, publisher, publisherUrl, publishedAt, seenAt,
 *     discoveredAt, sourceProvider, providerIds, language, imageUrl, tickers, financialTopics,
 *     originalSourceUrl, sourceRights, official }
 *
 * Rules:
 *   - A field is filled only from the provider's own data. A missing publisher stays null (the
 *     publisher domain is used only when the provider itself reports the domain, as GDELT does).
 *   - `publishedAt` is the publisher's publication time. GDELT does not report one: its
 *     `seendate` is when GDELT first indexed the article and is kept as `seenAt`, never copied
 *     into `publishedAt`. `discoveredAt` is when Ezana ingested it.
 *   - Records without an http(s) URL or a title are dropped (no `#` links, no placeholders).
 *   - `id` is a stable hash of the canonical URL, so the same story from two providers, or the
 *     same provider on two runs, is one record.
 */
import { createHash } from 'node:crypto';

const TRACKING =
  /^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$|cmpid$|ocid$|guccounter$|guce_|ref$|ref_src$|src$|smid$|cid$|taid$|ito$|mod$|__twitter_impression$|sr_share$|feature$|xtor$|spm$|share$)/i;

/** Canonical form of an article URL: https, lower-case host, no fragment, no tracking params. */
export function canonicalizeUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  u.protocol = 'https:';
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
  u.hash = '';
  for (const key of [...u.searchParams.keys()]) {
    if (TRACKING.test(key)) u.searchParams.delete(key);
  }
  u.searchParams.sort();
  u.pathname = u.pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
  return u.toString();
}

export function articleIdFor(canonicalUrl) {
  return createHash('sha1').update(String(canonicalUrl)).digest('hex').slice(0, 32);
}

const clean = (s, max = 600) => {
  if (s == null) return null;
  const t = String(s)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return null;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

const iso = (d) => {
  if (d == null || d === '') return null;
  const t = typeof d === 'number' ? new Date(d < 1e12 ? d * 1000 : d) : new Date(d);
  return Number.isFinite(t.getTime()) ? t.toISOString() : null;
};

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
};

function finish(base, { now = new Date() } = {}) {
  const canonicalUrl = canonicalizeUrl(base.url);
  const title = clean(base.title, 300);
  if (!canonicalUrl || !title) return null;
  return {
    id: articleIdFor(canonicalUrl),
    canonicalUrl,
    title,
    description: clean(base.description, 400),
    publisher: clean(base.publisher, 120),
    publisherUrl: base.publisherUrl || null,
    publishedAt: iso(base.publishedAt),
    seenAt: iso(base.seenAt),
    discoveredAt: now.toISOString(),
    sourceProvider: base.provider,
    providerIds: base.providerId ? { [base.provider]: String(base.providerId) } : {},
    language: base.language || null,
    /* Article images are not assumed to be licensed for reuse: never stored or shown. */
    imageUrl: null,
    tickers: [
      ...new Set((base.tickers || []).map((t) => String(t).trim().toUpperCase()).filter(Boolean)),
    ],
    financialTopics: [],
    originalSourceUrl: String(base.url).trim(),
    sourceRights: base.rights || null,
    official: !!base.official,
    officialCountries: base.officialCountries || [],
    /* The publisher's country as GDELT reports it. Metadata only: never used to place a story. */
    sourceCountry: base.sourceCountry || null,
  };
}

/* GDELT seendate "20261203T141500Z" -> ISO. */
export function parseGdeltDate(s) {
  const m = /^(\d{4})(\d{2})(\d{2})T?(\d{2})(\d{2})(\d{2})Z?$/.exec(String(s || ''));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : null;
}

/**
 * GDELT tokenizes headlines and returns them with spaces around punctuation
 * ("U . S . stocks end Mixed Thursday , Dow drops", "decades - long", "( COIN )"). This restores
 * the publisher's spacing only; no word is added, removed or reordered.
 */
export function cleanGdeltTitle(t) {
  if (!t) return t;
  return String(t)
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:?!%)\]’'])/g, '$1')
    .replace(/([(\[‘])\s+/g, '$1')
    .replace(/\b([A-Z])\.\s(?=[A-Z]\.)/g, '$1.')
    .replace(/(\w) - (\w)/g, '$1-$2')
    .replace(/(\d) (?=%)/g, '$1')
    .trim();
}

export function normalizeGdelt(a, opts) {
  if (!a) return null;
  return finish(
    {
      provider: 'gdelt',
      url: a.url,
      title: cleanGdeltTitle(a.title),
      description: null,
      publisher: a.domain || null,
      publisherUrl: a.domain ? `https://${a.domain}` : null,
      publishedAt: null,
      seenAt: parseGdeltDate(a.seendate),
      language: a.language ? String(a.language).toLowerCase() : null,
      sourceCountry: a.sourcecountry || null,
      rights:
        'Discovered via the GDELT Project. Headline and link only; the publisher holds the rights.',
    },
    opts,
  );
}

export function normalizeMarketaux(a, opts) {
  if (!a) return null;
  return finish(
    {
      provider: 'marketaux',
      providerId: a.uuid,
      url: a.url,
      title: a.title,
      description: a.description || a.snippet || null,
      publisher: a.source || null,
      publisherUrl: a.source ? `https://${String(a.source).replace(/^https?:\/\//, '')}` : null,
      publishedAt: a.published_at,
      language: a.language || null,
      imageUrl: a.image_url || null,
      tickers: (a.entities || []).map((e) => e?.symbol).filter(Boolean),
      rights: 'Marketaux news metadata. Headline, short description and link only.',
    },
    opts,
  );
}

export function normalizeFinnhub(a, opts, { ticker } = {}) {
  if (!a) return null;
  const related = String(a.related || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return finish(
    {
      provider: 'finnhub',
      providerId: a.id,
      url: a.url,
      title: a.headline,
      description: a.summary || null,
      publisher: a.source || null,
      publisherUrl: null,
      publishedAt: a.datetime,
      imageUrl: a.image || null,
      tickers: ticker ? [ticker, ...related] : related,
      rights: 'Finnhub news metadata. Headline, short summary and link only.',
    },
    opts,
  );
}

/** A row of public.news_articles_cache (Massive / Alpha Vantage pollers). */
export function normalizeCacheRow(r, opts) {
  if (!r) return null;
  const provider = String(r.id || '').startsWith('av') ? 'alphavantage' : 'massive';
  return finish(
    {
      provider,
      providerId: r.id,
      url: r.article_url,
      title: r.title,
      description: r.description || null,
      publisher: r.publisher_name || null,
      publisherUrl: r.publisher_homepage || null,
      publishedAt: r.published_utc,
      imageUrl: r.image_url || null,
      tickers: r.tickers || [],
      rights: 'Ezana news cache (provider metadata). Headline, short description and link only.',
    },
    opts,
  );
}

/** A parsed RSS item from an OFFICIAL_FEEDS entry. */
export function normalizeRssItem(item, feed, opts) {
  if (!item || !feed) return null;
  return finish(
    {
      provider: `rss:${feed.id}`,
      providerId: item.guid || item.link,
      url: item.link,
      title: item.title,
      description: item.description || null,
      publisher: feed.publisher,
      publisherUrl: feed.publisherUrl,
      publishedAt: item.date,
      language: 'en',
      rights: feed.rights,
      official: true,
      officialCountries: feed.countries,
    },
    opts,
  );
}

const titleKey = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function merge(a, b) {
  return {
    ...a,
    description: a.description || b.description,
    publisher: a.publisher || b.publisher,
    publisherUrl: a.publisherUrl || b.publisherUrl,
    publishedAt: a.publishedAt || b.publishedAt,
    seenAt: [a.seenAt, b.seenAt].filter(Boolean).sort()[0] || null,
    imageUrl: a.imageUrl || b.imageUrl,
    language: a.language || b.language,
    tickers: [...new Set([...a.tickers, ...b.tickers])],
    providerIds: { ...b.providerIds, ...a.providerIds },
    official: a.official || b.official,
    officialCountries: [
      ...new Set([...(a.officialCountries || []), ...(b.officialCountries || [])]),
    ],
  };
}

/**
 * Collapse duplicates:
 *   1. the same canonical URL from any provider (or the same provider on another run);
 *   2. the same publisher with the same headline (one story at two URLs);
 *   3. the same long headline from different publishers: syndicated copies (observed in GDELT:
 *      one wire story on a dozen sister sites). The copy kept is the earliest-published one; the
 *      others are counted in `syndicatedCopies`.
 * Different publishers reporting one event under their own headlines all stay.
 */
export function dedupeArticles(list) {
  const byId = new Map();
  for (const a of list) {
    if (!a) continue;
    byId.set(a.id, byId.has(a.id) ? merge(byId.get(a.id), a) : a);
  }
  const byPubTitle = new Map();
  const step2 = [];
  for (const a of byId.values()) {
    const host = (a.publisher || hostOf(a.canonicalUrl) || '').toLowerCase();
    const key = `${host}|${titleKey(a.title)}`;
    const hit = byPubTitle.get(key);
    if (hit != null) {
      step2[hit] = merge(step2[hit], a);
      continue;
    }
    byPubTitle.set(key, step2.length);
    step2.push(a);
  }
  const byTitle = new Map();
  const out = [];
  const t = (a) => displayTime(a).at || '9999';
  for (const a of step2) {
    const key = titleKey(a.title);
    const hit = key.length >= 30 ? byTitle.get(key) : undefined;
    if (hit == null) {
      if (key.length >= 30) byTitle.set(key, out.length);
      out.push({ ...a, syndicatedCopies: a.syndicatedCopies || 0 });
      continue;
    }
    const kept = out[hit];
    const winner = t(a) < t(kept) ? a : kept;
    out[hit] = { ...winner, syndicatedCopies: (kept.syndicatedCopies || 0) + 1 };
  }
  return out;
}

/** The time a card shows, and which kind it is. */
export function displayTime(a) {
  if (a?.publishedAt) return { at: a.publishedAt, kind: 'published' };
  if (a?.seenAt) return { at: a.seenAt, kind: 'seen' };
  return { at: null, kind: null };
}
