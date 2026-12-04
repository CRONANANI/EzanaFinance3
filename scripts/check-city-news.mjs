/**
 * City news engine tests (Dec 4 2026): normalization, deduplication, the article-to-city
 * classifier across every tested financial centre, query construction and quota planning,
 * subscription validation, notification selection and fingerprints, and the provider parsers.
 * All inputs are hand-written fixtures that exercise the rules; none of them is presented as
 * real news, and passing here is not production acceptance.
 *
 * Run: node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-city-news.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIES } from '../src/config/cityNewsSources.js';
import { OFFICIAL_FEEDS } from '../src/config/cityNewsFeeds.js';
import { CITY_EVIDENCE } from '../src/lib/city-news/evidence.js';
import {
  canonicalizeUrl,
  articleIdFor,
  normalizeGdelt,
  normalizeMarketaux,
  normalizeFinnhub,
  normalizeRssItem,
  normalizeCacheRow,
  dedupeArticles,
  displayTime,
  parseGdeltDate,
} from '../src/lib/city-news/normalize.js';
import { classifyArticle, classifyForAllCities } from '../src/lib/city-news/classify.js';
import {
  buildGdeltQuery,
  gdeltUnits,
  nextSlice,
  callsAllowed,
  finnhubTickers,
  marketauxSearch,
  gdeltCycleMinutes,
} from '../src/lib/city-news/queries.js';
import {
  parseGdeltArtList,
  parseRss,
  fetchGdelt,
  fetchOfficialFeed,
  getText,
} from '../src/lib/city-news/providers.js';
import {
  validateSubscription,
  resolveCityId,
  panelIdForCity,
  wantsTopic,
} from '../src/lib/city-news/subscriptions.js';
import {
  breakingEligible,
  breakingFingerprint,
  digestFingerprint,
  digestDue,
  selectDigestArticles,
  buildBreakingRow,
  buildDigestRow,
  isoWeek,
} from '../src/lib/city-news/notify.js';
import { notificationDestination } from '../src/lib/notifications/destination.js';
import { liveCityNews } from '../src/lib/city-news/read.js';

const NOW = Date.parse('2026-12-04T15:00:00Z');
const now = new Date(NOW);
const hoursAgo = (h) => new Date(NOW - h * 3600000).toISOString();

/* A hand-written test article in the normalized shape. */
let n = 0;
function art(title, description = null, extra = {}) {
  n += 1;
  return normalizeMarketaux(
    {
      uuid: `t${n}`,
      url: `https://news.example.com/story-${n}`,
      title,
      description,
      source: 'news.example.com',
      published_at: hoursAgo(2),
      entities: (extra.tickers || []).map((symbol) => ({ symbol })),
    },
    { now },
  );
}
const rel = (a, city) => classifyArticle(a, city, { now: NOW })?.relationship ?? null;

const TESTED = [
  'new-york',
  'toronto',
  'montreal',
  'london',
  'frankfurt',
  'tokyo',
  'hong-kong',
  'singapore',
  'mumbai',
  'dubai',
  'johannesburg',
  'lagos',
  'addis-ababa',
  'sao-paulo',
  'sydney',
];

/* ── registry ───────────────────────────────────────────────────────── */

test('every registry city has an evidence profile and vice versa', () => {
  assert.deepEqual(Object.keys(CITY_EVIDENCE).sort(), Object.keys(CITIES).sort());
  for (const id of TESTED) assert.ok(CITIES[id], id);
});

test('official feeds are https, dated and attached to every city in their countries', () => {
  for (const f of OFFICIAL_FEEDS) {
    assert.match(f.url, /^https:\/\//);
    assert.match(f.verifiedAt, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.ok(CITIES.toronto.rss.some((r) => r.id === 'bank-of-canada-press'));
  assert.ok(CITIES.montreal.rss.some((r) => r.id === 'bank-of-canada-press'));
  assert.ok(CITIES.frankfurt.rss.some((r) => r.id === 'ecb-press'));
  assert.deepEqual(CITIES.lagos.rss, []);
});

/* ── normalization ──────────────────────────────────────────────────── */

test('canonical URLs drop tracking, fragments, www and force https', () => {
  assert.equal(
    canonicalizeUrl('http://www.Example.com/a/b/?utm_source=x&id=2&fbclid=y#top'),
    'https://example.com/a/b?id=2',
  );
  assert.equal(canonicalizeUrl('#'), null);
  assert.equal(canonicalizeUrl('javascript:alert(1)'), null);
  assert.equal(articleIdFor('https://a.com/x'), articleIdFor('https://a.com/x'));
  assert.equal(articleIdFor('https://a.com/x').length, 32);
});

test('GDELT records keep first-seen time apart from publication time', () => {
  const a = normalizeGdelt(
    {
      url: 'https://www.reuters.com/x',
      title: 'Test headline',
      seendate: '20261204T120000Z',
      domain: 'reuters.com',
      language: 'English',
    },
    { now },
  );
  assert.equal(a.publishedAt, null);
  assert.equal(a.seenAt, '2026-12-04T12:00:00.000Z');
  assert.equal(a.publisher, 'reuters.com');
  assert.deepEqual(displayTime(a), { at: a.seenAt, kind: 'seen' });
  assert.equal(parseGdeltDate('bad'), null);
});

test('missing data is never invented', () => {
  assert.equal(normalizeMarketaux({ title: 'No link' }, { now }), null);
  assert.equal(normalizeMarketaux({ url: 'https://x.com/a' }, { now }), null);
  const a = normalizeFinnhub({ id: 1, url: 'https://x.com/a', headline: 'Headline only' }, { now });
  assert.equal(a.publisher, null);
  assert.equal(a.publishedAt, null);
  assert.equal(a.description, null);
  const c = normalizeCacheRow(
    { id: 'm1', title: 'T', article_url: 'https://y.com/1', published_utc: hoursAgo(1) },
    { now },
  );
  assert.equal(c.sourceProvider, 'massive');
  assert.equal(c.publishedAt, hoursAgo(1));
});

test('dedupe merges the same URL across providers and syndicated copies, keeps distinct reporting', () => {
  const a1 = normalizeGdelt(
    {
      url: 'https://pub.com/story?utm_medium=rss',
      title: 'Bank of Canada holds rates',
      seendate: '20261204T100000Z',
      domain: 'pub.com',
    },
    { now },
  );
  const a2 = normalizeMarketaux(
    {
      uuid: 'u',
      url: 'https://www.pub.com/story',
      title: 'Bank of Canada holds rates',
      source: 'pub.com',
      published_at: hoursAgo(5),
      description: 'desc',
    },
    { now },
  );
  const a3 = normalizeMarketaux(
    {
      uuid: 'v',
      url: 'https://other.com/boc',
      title: 'Bank of Canada holds rates',
      source: 'other.com',
      published_at: hoursAgo(5),
    },
    { now },
  );
  const a4 = normalizeMarketaux(
    {
      uuid: 'w',
      url: 'https://pub.com/amp/story',
      title: 'Bank of Canada Holds Rates!',
      source: 'pub.com',
      published_at: hoursAgo(5),
    },
    { now },
  );
  const out = dedupeArticles([a1, a2, a3, a4]);
  assert.equal(out.length, 2);
  const merged = out.find((x) => x.publisher === 'pub.com');
  assert.equal(merged.publishedAt, hoursAgo(5));
  assert.equal(merged.description, 'desc');
  assert.ok(merged.providerIds.marketaux);
});

/* ── classification ─────────────────────────────────────────────────── */

test('exchange news is city-specific for its own city only', () => {
  const a = art('Toronto Stock Exchange extends trading hours for listed companies');
  assert.equal(rel(a, 'toronto'), 'city');
  assert.notEqual(rel(a, 'montreal'), 'city');
  const lse = art('London Stock Exchange approves new listing rules');
  assert.equal(rel(lse, 'london'), 'city');
  const cme = art('CME Group launches new interest rate futures contract');
  assert.equal(rel(cme, 'chicago'), 'city');
  assert.equal(rel(cme, 'new-york'), null);
});

test('a central bank decision is regional for every city in the country, not city-specific', () => {
  const a = art('Bank of Canada cuts its policy rate by 25 basis points');
  for (const c of ['toronto', 'montreal']) {
    const r = classifyArticle(a, c, { now: NOW });
    assert.equal(r.relationship, 'regional', c);
    assert.equal(r.topic, 'central-banks');
  }
  assert.equal(rel(a, 'london'), null);
  const boe = art('UK inflation rises as Bank of England weighs next move');
  assert.equal(rel(boe, 'london'), 'regional');
});

test('same-country cities are kept apart', () => {
  const ny = art('Wall Street stocks rally as investors cheer earnings');
  assert.equal(rel(ny, 'new-york'), 'city');
  for (const c of ['boston', 'miami', 'chicago', 'san-francisco'])
    assert.notEqual(rel(ny, c), 'city', c);
  const syd = art('ASX shares climb as miners rally in Sydney trade');
  assert.equal(rel(syd, 'sydney'), 'city');
  assert.notEqual(rel(syd, 'melbourne'), 'city');
  const mtl = art('Montreal Exchange reports record options volume');
  assert.equal(rel(mtl, 'montreal'), 'city');
  assert.notEqual(rel(mtl, 'toronto'), 'city');
});

test('a ticker-only link is related-company coverage, never city-specific', () => {
  const a = art('Quarterly earnings beat estimates as revenue grows', null, { tickers: ['GS'] });
  assert.equal(rel(a, 'new-york'), 'company');
  const r = classifyArticle(a, 'new-york', { now: NOW });
  assert.equal(r.evidence[0].field, 'ticker');
  /* The old listing-based map put Palantir under San Francisco; HQ evidence does not. */
  const p = art('Palantir shares jump after earnings', null, { tickers: ['PLTR'] });
  assert.equal(rel(p, 'san-francisco'), null);
});

test('a named headquartered company is related-company coverage', () => {
  assert.equal(rel(art('Deutsche Bank profit rises on trading revenue'), 'frankfurt'), 'company');
  assert.equal(rel(art('Safaricom raises dividend after strong results'), 'nairobi'), 'company');
  assert.equal(rel(art('Dangote refinery deal lifts shares of suppliers'), 'lagos'), 'company');
});

test('broad words alone never place a story', () => {
  for (const t of [
    'Tech stocks rally as AI enthusiasm grows',
    'Energy prices climb on supply worries',
    'American investors pile into finance shares',
    'Startup funding round values fintech firm',
  ]) {
    const matches = classifyForAllCities(art(t), { now: NOW });
    assert.equal(matches.filter((m) => m.relationship === 'city').length, 0, t);
  }
});

test('non-financial stories are dropped even when they name the city', () => {
  assert.equal(rel(art('Tokyo hosts marathon as thousands line the streets'), 'tokyo'), null);
  assert.equal(rel(art('Paris Saint-Germain wins the derby'), 'paris'), null);
});

test('ambiguous city names need country evidence or count at half weight', () => {
  assert.equal(rel(art('London, Ontario housing market cools'), 'london'), null);
  assert.equal(rel(art('Santiago de Compostela tourism economy booms'), 'santiago'), null);
  assert.equal(rel(art('Lagos stocks climb as Nigerian banks rally'), 'lagos'), 'city');
  /* "Sydney" with no Australian context: half weight, not enough for city-specific. */
  assert.notEqual(rel(art('Sydney market report'), 'sydney'), 'city');
  assert.equal(rel(art('Sydney property market slows as Australian rates bite'), 'sydney'), 'city');
});

test('a city named only in the summary is not city-specific on its own', () => {
  const a = art(
    'Stocks slip as bond yields rise',
    'Traders in Frankfurt and elsewhere sold shares.',
  );
  assert.notEqual(rel(a, 'frankfurt'), 'city');
});

test('the fifteen tested centres each recognise their own exchange or name', () => {
  const lines = {
    'new-york': 'NYSE suspends trading in shares after a glitch',
    toronto: 'TSX ends higher as bank stocks rally',
    montreal: 'Montreal Exchange lists new derivatives contracts',
    london: 'FTSE firms on the London Stock Exchange rally on earnings',
    frankfurt: 'Deutsche Börse reports higher trading revenue on Xetra',
    tokyo: 'Tokyo Stock Exchange prepares market reform for listed firms',
    'hong-kong': 'Hang Seng Index rebounds as Hong Kong stocks rally',
    singapore: 'SGX shares rise as Singapore Exchange volumes climb',
    mumbai: 'BSE Sensex hits record as Dalal Street rallies',
    dubai: 'Dubai Financial Market index climbs on property shares',
    johannesburg: 'JSE all share index gains as Johannesburg miners rally',
    lagos: 'NGX all share index rises on Nigerian Exchange',
    'addis-ababa': 'Ethiopian Securities Exchange lists its first bank shares',
    'sao-paulo': 'Ibovespa climbs as São Paulo stocks rally',
    sydney: 'Australian Securities Exchange shares rise in early trade',
  };
  for (const [city, title] of Object.entries(lines)) {
    const a = art(title);
    assert.equal(rel(a, city), 'city', `${city}: ${title}`);
  }
});

test('official releases are regional only for their own countries', () => {
  const feed = OFFICIAL_FEEDS.find((f) => f.id === 'bank-of-england-news');
  const a = normalizeRssItem(
    {
      title: 'Statistical notice published',
      link: 'https://www.bankofengland.co.uk/x',
      date: hoursAgo(1),
    },
    feed,
    { now },
  );
  const r = classifyArticle(a, 'london', { now: NOW });
  assert.equal(r.relationship, 'regional');
  assert.equal(r.topic, 'central-banks');
  assert.match(r.reason, /Official release from Bank of England/);
  assert.equal(classifyArticle(a, 'toronto', { now: NOW }), null);
});

test('evidence and reason are stored with every match', () => {
  const r = classifyArticle(art('Toronto Stock Exchange halts trading'), 'toronto', { now: NOW });
  assert.ok(r.evidence.length >= 1);
  assert.equal(r.version, 'cn-1.0');
  assert.match(r.reason, /toronto stock exchange/i);
  assert.ok(r.score > 0 && r.score <= 100);
});

/* ── queries and quotas ─────────────────────────────────────────────── */

test('GDELT queries are bounded, quoted and financial', () => {
  const units = gdeltUnits();
  assert.ok(units.length > 36);
  for (const u of units) {
    const q = buildGdeltQuery(u);
    assert.ok(q, `${u.kind}:${u.id}`);
    assert.match(q, /sourcelang:english$/);
    assert.ok(q.length < 600, `${u.id} query too long`);
  }
  assert.match(buildGdeltQuery({ kind: 'city', id: 'toronto' }), /"toronto stock exchange"/);
  /* Ambiguous names are not searched on their own. */
  assert.doesNotMatch(buildGdeltQuery({ kind: 'city', id: 'lagos' }), /"lagos"/);
  assert.ok(gdeltCycleMinutes(15) <= 120);
});

test('rotation wraps and daily budgets are respected', () => {
  const units = [1, 2, 3, 4, 5];
  assert.deepEqual(nextSlice(units, 3, 3), { slice: [4, 5, 1], cursor: 1 });
  assert.deepEqual(nextSlice([], 3, 3), { slice: [], cursor: 0 });
  assert.equal(
    callsAllowed(
      { day: '2026-12-04', callsToday: 19 },
      { today: '2026-12-04', dailyBudget: 20, perRun: 2 },
    ),
    1,
  );
  assert.equal(
    callsAllowed(
      { day: '2026-12-04', callsToday: 20 },
      { today: '2026-12-04', dailyBudget: 20, perRun: 2 },
    ),
    0,
  );
  assert.equal(
    callsAllowed(
      { day: '2026-12-03', callsToday: 20 },
      { today: '2026-12-04', dailyBudget: 20, perRun: 2 },
    ),
    2,
  );
});

test('Finnhub only gets plain US symbols; Marketaux searches stay short', () => {
  for (const t of finnhubTickers()) assert.match(t.ticker, /^[A-Z]{1,5}$/);
  assert.ok(marketauxSearch('CA').split(' | ').length <= 8);
});

/* ── provider parsing and failures ──────────────────────────────────── */

test('GDELT throttle text and bad bodies are reported, not thrown', () => {
  assert.equal(
    parseGdeltArtList('Please limit requests to one every 5 seconds').error,
    'rate_limited',
  );
  assert.equal(parseGdeltArtList('<html>').error, 'bad_response');
  assert.equal(
    parseGdeltArtList('{"articles":[{"url":"https://a.com/1","title":"x"}]}').articles.length,
    1,
  );
});

test('RSS 2.0 and RSS 1.0 (RDF) both parse', () => {
  const rss2 =
    '<?xml version="1.0"?><rss version="2.0"><channel><title>T</title><item><title>Rate decision</title><link>https://cb.example/1</link><pubDate>Thu, 03 Dec 2026 15:00:00 GMT</pubDate></item></channel></rss>';
  const rdf =
    '<?xml version="1.0"?><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel rdf:about="x"><title>T</title></channel><item rdf:about="https://cb.example/2"><title>Press release</title><link>https://cb.example/2</link><dc:date>2026-12-01T10:00:54+00:00</dc:date></item></rdf:RDF>';
  assert.deepEqual(
    parseRss(rss2).map((i) => [i.title, i.link]),
    [['Rate decision', 'https://cb.example/1']],
  );
  const r1 = parseRss(rdf);
  assert.equal(r1[0].link, 'https://cb.example/2');
  assert.equal(r1[0].date, '2026-12-01T10:00:54+00:00');
  assert.deepEqual(parseRss('not xml'), []);
});

test('provider failures degrade to an error code', async () => {
  const fail = async () => {
    throw Object.assign(new Error('x'), { name: 'TypeError' });
  };
  const r = await fetchGdelt('"x"', { now, fetchImpl: fail });
  assert.deepEqual([r.articles.length, r.error], [0, 'fetch_failed']);
  const limited = async () =>
    new Response('slow down', { status: 429, headers: { 'retry-after': '120' } });
  assert.equal((await getText('https://x.test', { fetchImpl: limited })).error, 'rate_limited');
  const feed = OFFICIAL_FEEDS[0];
  const r2 = await fetchOfficialFeed(feed, {
    now,
    fetchImpl: async () => new Response('nope', { status: 500 }),
  });
  assert.equal(r2.error, 'http_500');
});

test('BoJ statistical spreadsheets are skipped', async () => {
  const feed = OFFICIAL_FEEDS.find((f) => f.id === 'boj-whats-new');
  const body =
    '<rss version="2.0"><channel><item><title>Data</title><link>http://www.boj.or.jp/en/x.xlsx</link><pubDate>Thu, 03 Dec 2026 08:50:00 +0900</pubDate></item><item><title>Statement on Monetary Policy</title><link>http://www.boj.or.jp/en/mopo/a.htm</link><pubDate>Thu, 03 Dec 2026 08:50:00 +0900</pubDate></item></channel></rss>';
  const r = await fetchOfficialFeed(feed, { now, fetchImpl: async () => new Response(body) });
  assert.equal(r.articles.length, 1);
  assert.match(r.articles[0].canonicalUrl, /^https:\/\/boj\.or\.jp\//);
});

test('the live fallback classifies and never returns placeholders', async () => {
  const gdelt = JSON.stringify({
    articles: [
      {
        url: 'https://pub.example/tsx',
        title: 'TSX closes higher as bank stocks rally',
        seendate: '20261204T130000Z',
        domain: 'pub.example',
        language: 'English',
      },
      {
        url: 'https://pub.example/hockey',
        title: 'Toronto wins hockey game',
        seendate: '20261204T130000Z',
        domain: 'pub.example',
        language: 'English',
      },
    ],
  });
  const fetchImpl = async (url) =>
    String(url).includes('gdeltproject')
      ? new Response(gdelt)
      : new Response('<rss version="2.0"><channel></channel></rss>');
  const { sections } = await liveCityNews('toronto', { now, fetchImpl });
  assert.equal(sections.city.length, 1);
  assert.equal(sections.city[0].timeKind, 'seen');
  for (const list of Object.values(sections))
    for (const a of list) assert.match(a.url, /^https:\/\//);
});

/* ── subscriptions ──────────────────────────────────────────────────── */

test('subscription validation', () => {
  assert.deepEqual(validateSubscription({ cityId: 'london' }).value, {
    cityId: 'london',
    topics: ['all'],
    frequency: 'daily',
    channels: ['in_app'],
    enabled: true,
  });
  assert.equal(validateSubscription({ cityId: 'atlantis' }).ok, false);
  assert.equal(validateSubscription({ cityId: 'london', topics: ['crypto'] }).ok, false);
  assert.equal(validateSubscription({ cityId: 'london', topics: [] }).ok, false);
  assert.equal(validateSubscription({ cityId: 'london', frequency: 'hourly' }).ok, false);
  assert.equal(validateSubscription({ cityId: 'london', channels: ['email'] }).ok, false);
  assert.equal(validateSubscription({ cityId: 'london', channels: [] }).ok, false);
  assert.deepEqual(
    validateSubscription({ cityId: 'london', topics: ['all', 'markets'] }).value.topics,
    ['all'],
  );
  assert.equal(validateSubscription({ cityId: 'london', enabled: false }).value.enabled, false);
  assert.equal(resolveCityId('new_york'), 'new-york');
  assert.equal(resolveCityId('newyork'), 'new-york');
  assert.equal(panelIdForCity('new-york'), 'newyork');
  assert.ok(wantsTopic({ topics: ['all'] }, 'economy'));
  assert.ok(!wantsTopic({ topics: ['markets'] }, 'economy'));
});

/* ── notifications ──────────────────────────────────────────────────── */

const matchFor = (relationship, score, ageH, extra = {}) => ({
  article_id: 'abc',
  city_id: 'london',
  relationship,
  score,
  topic: extra.topic || 'markets',
  article: {
    title: 'LSE headline',
    publisher: 'reuters.com',
    publishedAt: hoursAgo(ageH),
    official: !!extra.official,
  },
});

test('breaking eligibility: strong, fresh, city-specific or official central bank', () => {
  assert.ok(breakingEligible(matchFor('city', 70, 1), NOW));
  assert.ok(!breakingEligible(matchFor('city', 40, 1), NOW));
  assert.ok(!breakingEligible(matchFor('city', 70, 8), NOW));
  assert.ok(!breakingEligible(matchFor('regional', 90, 1), NOW));
  assert.ok(
    breakingEligible(matchFor('regional', 60, 1, { official: true, topic: 'central-banks' }), NOW),
  );
  assert.ok(!breakingEligible(matchFor('company', 90, 1), NOW));
});

test('fingerprints dedupe across cities, runs and periods', () => {
  assert.equal(breakingFingerprint('abc'), 'city-news:abc');
  assert.equal(digestFingerprint('london', 'daily', now), 'city-digest:daily:london:2026-12-04');
  assert.equal(
    digestFingerprint('london', 'weekly', now),
    `city-digest:weekly:london:${isoWeek(now)}`,
  );
  assert.equal(isoWeek(new Date('2026-12-04T00:00:00Z')), '2026-W49');
});

test('digests are due once per period', () => {
  const mon = new Date('2026-12-07T12:41:00Z');
  assert.ok(digestDue({ enabled: true, frequency: 'daily', last_digest_at: null }, now));
  assert.ok(!digestDue({ enabled: true, frequency: 'daily', last_digest_at: hoursAgo(3) }, now));
  assert.ok(!digestDue({ enabled: false, frequency: 'daily' }, now));
  assert.ok(!digestDue({ enabled: true, frequency: 'weekly', last_digest_at: null }, now));
  assert.ok(digestDue({ enabled: true, frequency: 'weekly', last_digest_at: null }, mon));
  assert.ok(!digestDue({ enabled: true, frequency: 'breaking' }, now));
});

test('digest selection orders city, company, regional and respects topics', () => {
  const rows = [
    { id: 1, relationship: 'regional', score: 90, topic: 'economy', time: hoursAgo(1), title: 'r' },
    { id: 2, relationship: 'city', score: 60, topic: 'markets', time: hoursAgo(5), title: 'c' },
    {
      id: 3,
      relationship: 'company',
      score: 70,
      topic: 'companies',
      time: hoursAgo(2),
      title: 'co',
    },
  ];
  assert.deepEqual(
    selectDigestArticles(rows, { topics: ['all'] }).map((r) => r.id),
    [2, 3, 1],
  );
  assert.deepEqual(
    selectDigestArticles(rows, { topics: ['economy'] }).map((r) => r.id),
    [1],
  );
});

test('notification rows open the city drawer and carry city, topic, publisher and time', () => {
  const row = buildBreakingRow('u1', matchFor('city', 70, 1));
  assert.equal(row.type, 'city_news');
  assert.match(row.title, /^London: Markets$/);
  assert.match(row.content, /reuters\.com · Markets · City-specific · published Dec 4, 14:00 UTC/);
  assert.deepEqual(
    notificationDestination({ type: row.type, content: row.content }).href,
    '/market-analysis?city=london',
  );
  const d = buildDigestRow('u1', { city_id: 'tel-aviv', frequency: 'weekly' }, [
    { title: 'A', publisher: 'globes.co.il' },
    { title: 'B' },
  ]);
  assert.equal(d.title, 'Tel Aviv weekly digest · 2 stories');
  assert.equal(
    notificationDestination({ type: d.type, content: d.content }).href,
    '/market-analysis?city=tel-aviv',
  );
});
