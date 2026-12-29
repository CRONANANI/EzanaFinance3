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
  gdeltSchedule,
  nextGdeltUnits,
  unitAt,
  cityFamilies,
  gdeltUrl,
  gdeltCadence,
  TIER1_CITIES,
  COUNTRY_FAMILIES,
  CITIES_WITHOUT_MARKER,
  nextSlice,
  callsAllowed,
  finnhubTickers,
  marketauxSearch,
} from '../src/lib/city-news/queries.js';
import { providerStatus, inCooldown } from '../src/lib/city-news/ingest.js';
import { coverageFrom } from '../src/lib/city-news/read.js';
import { readFileSync } from 'node:fs';
import { PANEL_ID_TO_CITY_ID } from '../src/config/cityNewsSources.js';
import { cleanGdeltTitle } from '../src/lib/city-news/normalize.js';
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
  const ny = art('New York Stock Exchange extends trading hours as investors cheer earnings');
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
  assert.equal(r.version, 'cn-1.4');
  assert.match(r.reason, /toronto stock exchange/i);
  assert.ok(r.score > 0 && r.score <= 100);
});

/* ── queries and quotas ─────────────────────────────────────────────── */

test('every map marker maps to a registry city', () => {
  const src = readFileSync(new URL('../src/components/ui/world-map.tsx', import.meta.url), 'utf8');
  const panels = [...src.matchAll(/panelId:\s*'([a-z]+)'/g)].map((m) => m[1]);
  for (const p of panels) {
    assert.ok(PANEL_ID_TO_CITY_ID[p], `marker ${p} has no city id`);
    assert.ok(
      CITIES[PANEL_ID_TO_CITY_ID[p]],
      `marker ${p} -> ${PANEL_ID_TO_CITY_ID[p]} not in CITIES`,
    );
  }
  /* Every registry city has a marker except the ones listed as having none (Hamilton). */
  const marked = new Set(panels.map((p) => PANEL_ID_TO_CITY_ID[p]));
  const unmarked = Object.keys(CITIES)
    .filter((id) => !marked.has(id))
    .sort();
  assert.deepEqual(unmarked, [...CITIES_WITHOUT_MARKER].sort());
  assert.ok(
    !gdeltSchedule().some((u) => u.kind === 'city' && CITIES_WITHOUT_MARKER.includes(u.id)),
  );
});

test('GDELT queries: every unit is bounded, quoted and financial', () => {
  const schedule = gdeltSchedule();
  const check = (q, where) => {
    assert.match(q, /sourcelang:english$/, where);
    assert.ok(q.length < 420, `${where} query too long (${q.length})`);
    assert.doesNotMatch(
      q.replace(/ OR /g, ' '),
      /(^|[\s(])[A-Z]{2,5}([\s)]|$)/,
      `${where}: bare acronym in ${q}`,
    );
    const words = q.replace(/"[^"]*"/g, '').match(/[\p{L}]+/gu) || [];
    for (const w of words)
      if (!['or', 'sourcelang', 'english'].includes(w.toLowerCase()))
        assert.ok(w.length >= 3, `${w} in ${q}`);
  };
  const families = new Set();
  for (const u of schedule) {
    check(buildGdeltQuery(u), `${u.family}#${u.part}`);
    families.add(u.family);
  }
  for (const f of [
    'exchange',
    'markets',
    'banking',
    'corporate',
    'commodities',
    'central-bank',
    'macro',
    'debt-currency',
    'regulation',
  ]) {
    assert.ok(families.has(f), `family ${f} never used`);
  }
  /* Single-city and single-country builders stay valid too. */
  for (const id of Object.keys(CITIES))
    for (const f of cityFamilies(id))
      check(buildGdeltQuery({ kind: 'city', id, family: f }), `${id}:${f}`);
  assert.match(
    buildGdeltQuery({ kind: 'city', id: 'toronto', family: 'exchange' }),
    /"toronto stock exchange"/,
  );
  assert.match(
    buildGdeltQuery({ kind: 'city', id: 'lagos', family: 'markets' }),
    /^lagos "nigeria"/,
  );
  assert.match(
    buildGdeltQuery({ kind: 'country', id: 'CA', family: 'central-bank' }),
    /"bank of canada"/,
  );
});

test('GDELT URL uses the DOC 2.0 ArtList parameters', () => {
  const u = new URL(gdeltUrl('"bank of canada" (rates OR inflation) sourcelang:english'));
  assert.equal(u.origin + u.pathname, 'https://api.gdeltproject.org/api/v2/doc/doc');
  assert.equal(u.searchParams.get('mode'), 'artlist');
  assert.equal(u.searchParams.get('format'), 'json');
  assert.equal(u.searchParams.get('maxrecords'), '50');
  assert.equal(u.searchParams.get('sort'), 'datedesc');
  assert.equal(u.searchParams.get('timespan'), '1d');
  assert.equal(
    u.searchParams.get('query'),
    '"bank of canada" (rates OR inflation) sourcelang:english',
  );
});

test('GDELT schedule is fair and batched: every marker city covered, tier-1 most often', () => {
  const schedule = gdeltSchedule();
  for (const id of Object.keys(CITIES)) {
    const n = schedule.filter((u) => u.cities.includes(id)).length;
    if (CITIES_WITHOUT_MARKER.includes(id)) assert.equal(n, 0, id);
    else assert.ok(n >= (TIER1_CITIES.includes(id) ? 4 : 2), `${id} in ${n} units`);
  }
  /* Ambiguous names are never OR'd into a name batch: they get their own unit with the country. */
  for (const u of schedule.filter((x) => x.family === 'markets' || x.family === 'banking')) {
    if (u.cities.length > 1)
      for (const id of u.cities)
        assert.ok(
          ![
            'london',
            'paris',
            'sydney',
            'lagos',
            'dublin',
            'melbourne',
            'santiago',
            'lima',
          ].includes(id),
          `${id} batched`,
        );
  }
  /* Every country with a marker city is in a central-bank batch. */
  const cb = new Set(schedule.filter((u) => u.family === 'central-bank').flatMap((u) => u.cities));
  for (const cc of new Set(
    Object.keys(CITIES)
      .filter((id) => !CITIES_WITHOUT_MARKER.includes(id))
      .map((id) => CITIES[id].countryCode),
  )) {
    assert.ok(cb.has(`country:${cc}`), `no central bank batch for ${cc}`);
  }
  const L = schedule.length;
  const a = nextGdeltUnits(L - 2, 4, schedule);
  assert.equal(a.cursor, L + 2);
  assert.deepEqual(a.units[2], unitAt(schedule, L));
  assert.deepEqual(unitAt(schedule, L + 3), schedule[3]);
  const cad = gdeltCadence(15);
  assert.ok(cad.tier1EveryMinutes <= 60, `tier-1 every ${cad.tier1EveryMinutes} min`);
  assert.ok(cad.cycleMinutes <= 120, `cycle ${cad.cycleMinutes} min`);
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

test('a drawer fallback never calls GDELT and never returns placeholders', async () => {
  const calls = [];
  const rss =
    '<rss version="2.0"><channel><item><title>Bank of Canada maintains policy rate</title><link>https://www.bankofcanada.ca/2026/12/x</link><pubDate>Wed, 03 Dec 2026 15:00:00 GMT</pubDate></item></channel></rss>';
  const fetchImpl = async (url) => {
    calls.push(String(url));
    return new Response(rss);
  };
  const { sections } = await liveCityNews('toronto', { now, fetchImpl });
  assert.ok(
    calls.every((u) => !u.includes('gdeltproject')),
    'GDELT was called',
  );
  assert.equal(sections.regional.length, 1);
  for (const list of Object.values(sections))
    for (const a of list) assert.match(a.url, /^https:\/\//);
});

test('GDELT responses: throttle, invalid query, invalid body, empty success, ok', () => {
  const throttle =
    'Please limit requests to one every 5 seconds or contact kalev.leetaru5@gmail.com for larger queries.';
  assert.equal(parseGdeltArtList(throttle).status, 'rate_limited');
  assert.equal(parseGdeltArtList('The specified phrase is too short.').status, 'invalid_query');
  assert.equal(parseGdeltArtList('<html><body>502</body></html>').status, 'invalid_response');
  assert.equal(parseGdeltArtList('[1,2]').status, 'invalid_response');
  assert.equal(parseGdeltArtList('{}').status, 'empty');
  assert.equal(parseGdeltArtList('{"articles":[]}').status, 'empty');
  const ok = parseGdeltArtList('{"articles":[{"url":"https://a.com/1","title":"x"}]}');
  assert.deepEqual([ok.status, ok.articles.length], ['ok', 1]);
});

test('GDELT over HTTP: 429 and 200-with-throttle-text are rate limits; timeouts are provider errors', async () => {
  const throttle = 'Please limit requests to one every 5 seconds';
  const r429 = await fetchGdelt('"x"', {
    now,
    fetchImpl: async () => new Response(throttle, { status: 429 }),
  });
  assert.equal(r429.status, 'rate_limited');
  const r200 = await fetchGdelt('"x"', {
    now,
    fetchImpl: async () => new Response(throttle, { status: 200 }),
  });
  assert.equal(r200.status, 'rate_limited');
  const slow = async () => {
    throw Object.assign(new Error('t'), { name: 'TimeoutError' });
  };
  const rt = await fetchGdelt('"x"', { now, fetchImpl: slow, timeoutMs: 50 });
  assert.deepEqual([rt.status, rt.error], ['provider_error', 'timeout']);
  const bad = await fetchGdelt('"x"', {
    now,
    fetchImpl: async () => new Response('<html>oops</html>'),
  });
  assert.equal(bad.status, 'invalid_response');
  const none = await fetchGdelt('"x"', { now, fetchImpl: async () => new Response('{}') });
  assert.deepEqual([none.status, none.articles.length, none.error], ['empty', 0, null]);
});

test('provider status roll-up and GDELT cooldown', () => {
  assert.equal(providerStatus([{ status: 'ok' }, { status: 'empty' }]), 'ok');
  assert.equal(providerStatus([{ status: 'empty' }]), 'empty');
  assert.equal(providerStatus([]), 'empty');
  assert.equal(providerStatus([{ status: 'ok' }, { status: 'rate_limited' }]), 'partial');
  assert.equal(providerStatus([{ status: 'rate_limited' }]), 'rate_limited');
  assert.equal(providerStatus([{ status: 'invalid_query' }]), 'invalid_query');
  assert.ok(inCooldown({ last_error: 'rate_limited: x', last_error_at: hoursAgo(0.05) }, NOW));
  assert.ok(!inCooldown({ last_error: 'rate_limited: x', last_error_at: hoursAgo(1) }, NOW));
  assert.ok(
    !inCooldown({ last_error: 'provider_error: timeout', last_error_at: hoursAgo(0.1) }, NOW),
  );
});

test('coverage: stale, unavailable and GDELT state', () => {
  const states = {
    gdelt: {
      last_run_at: hoursAgo(0.2),
      last_success_at: hoursAgo(5),
      consecutive_failures: 2,
      last_error: 'rate_limited: x',
    },
    marketaux: {
      last_run_at: hoursAgo(0.2),
      last_success_at: hoursAgo(4),
      consecutive_failures: 1,
      last_error: 'provider_error',
    },
  };
  const c = coverageFrom(states, now);
  assert.deepEqual([c.stale, c.unavailable, c.gdelt], [true, true, 'cooldown']);
  const fine = coverageFrom(
    {
      gdelt: {
        last_run_at: hoursAgo(0.2),
        last_success_at: hoursAgo(0.2),
        consecutive_failures: 0,
        last_count: 0,
      },
    },
    now,
  );
  assert.deepEqual([fine.stale, fine.unavailable, fine.gdelt], [false, false, 'empty']);
  assert.deepEqual(coverageFrom({}, now), {
    updatedAt: null,
    stale: true,
    unavailable: false,
    gdelt: null,
  });
});

test('GDELT titles: tokenizer spacing restored, words untouched (real headlines)', () => {
  assert.equal(
    cleanGdeltTitle('U . S . stocks end Mixed Thursday , Dow Jones drops 101 points'),
    'U.S. stocks end Mixed Thursday, Dow Jones drops 101 points',
  );
  assert.equal(
    cleanGdeltTitle('Coinbase Global ( COIN ) Is Giving Investors Reasons to Worry'),
    'Coinbase Global (COIN) Is Giving Investors Reasons to Worry',
  );
  assert.equal(
    cleanGdeltTitle('Japan is finally breaking out of its decades - long torpor'),
    'Japan is finally breaking out of its decades-long torpor',
  );
  assert.equal(
    cleanGdeltTitle('Partner Insight : CIO view : Comfortable'),
    'Partner Insight: CIO view: Comfortable',
  );
  assert.equal(cleanGdeltTitle('Shares rise 3 % on results'), 'Shares rise 3% on results');
});

test('syndicated copies of one headline collapse to one article; images are never kept', () => {
  const mk = (domain, h) =>
    normalizeGdelt(
      {
        url: `https://${domain}/a`,
        title: 'U . S . stocks end Mixed Thursday , Dow Jones drops 101 points',
        seendate: `20261204T0${h}0000Z`,
        domain,
        socialimage: 'https://img.example/x.jpg',
      },
      { now },
    );
  const out = dedupeArticles([
    mk('baltimorestar.com', 3),
    mk('sandiegosun.com', 2),
    mk('haitisun.com', 4),
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].publisher, 'sandiegosun.com');
  assert.equal(out[0].syndicatedCopies, 2);
  assert.equal(out[0].imageUrl, null);
  const s1 = normalizeGdelt(
    {
      url: 'https://a.com/1',
      title: 'Markets wrap',
      seendate: '20261204T010000Z',
      domain: 'a.com',
    },
    { now },
  );
  const s2 = normalizeGdelt(
    {
      url: 'https://b.com/1',
      title: 'Markets wrap',
      seendate: '20261204T010000Z',
      domain: 'b.com',
    },
    { now },
  );
  assert.equal(dedupeArticles([s1, s2]).length, 2);
});

test('listing notation and "Wall Street" as an idiom are not city evidence (observed live)', () => {
  const amex = art(
    'American Express Declares Regular Quarterly Dividend on Common Shares',
    'American Express Company (NYSE: AXP) announced a quarterly dividend.',
    { tickers: ['AXP'] },
  );
  assert.equal(rel(amex, 'new-york'), 'company');
  assert.equal(
    rel(art('BlackRock (NYSE:BLK) Dividend Quality Supports Income Case'), 'new-york'),
    'company',
  );
  const listed = art(
    'Shares of the miner, listed on the Johannesburg Stock Exchange, rose after results',
  );
  assert.notEqual(rel(listed, 'johannesburg'), 'city');
  assert.equal(
    rel(art("Micron upgraded, Instacart downgraded: Wall Street's top analyst calls"), 'new-york'),
    'regional',
  );
  assert.equal(
    rel(art('Goldman Acquires NEOS Investments: Can It Gain Ground in Active ETFs?'), 'new-york'),
    'company',
  );
  assert.equal(
    rel(art('NYSE halts trading in shares after a technical glitch'), 'new-york'),
    'city',
  );
  assert.equal(
    rel(art('Partner Insight: TSX listings rebound as Toronto IPO market reopens'), 'toronto'),
    'city',
  );
});

test('a GDELT body mention of a city is not city-specific (observed live)', () => {
  /* A live GDELT query for London returned these headlines because London is in the body. */
  for (const t of [
    'Japan is finally breaking out of its decades-long torpor',
    'Cyber risks moving too fast for world finance watchdogs',
    'US stocks close mixed as Nasdaq rises, Dow slips ahead of jobs report',
  ]) {
    const a = normalizeGdelt(
      {
        url: `https://x.example/${encodeURIComponent(t)}`,
        title: t,
        seendate: '20261204T110000Z',
        domain: 'x.example',
      },
      { now },
    );
    assert.notEqual(rel(a, 'london'), 'city', t);
  }
});

test('no template-built regexes with escapes in the engine (the production minifier breaks them)', () => {
  /* Observed Dec 4 2026: new RegExp(`\\(?\\b...`) compiled to a string holding a backspace
     character, so "(NYSE:BLK)" was never stripped in production. Use regex literals. */
  for (const f of [
    'classify.js',
    'normalize.js',
    'queries.js',
    'providers.js',
    'ingest.js',
    'read.js',
    'notify.js',
    'store.js',
  ]) {
    const src = readFileSync(new URL(`../src/lib/city-news/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(
      src,
      /new RegExp\(\s*`[^`]*\\\\[bdswBDSW]/,
      `${f} builds an escaped regex from a template`,
    );
  }
});

test('city names inside company or institution names are not city evidence (observed live)', () => {
  /* Real headlines from production (Finnhub, Bank of England), Dec 4 2026. */
  assert.equal(
    rel(art('What Toronto Dominion Bank (TD) Said on Its Q4 Earnings Call'), 'toronto'),
    'company',
  );
  assert.equal(rel(art('Toronto-Dominion: Fiscal Q4 Earnings Snapshot'), 'toronto'), 'company');
  const mas = normalizeRssItem(
    {
      title:
        'The Bank of England, the Monetary Authority of Singapore, and the Bank of Thailand: Project update',
      link: 'https://www.bankofengland.co.uk/news/2026/x',
      date: hoursAgo(2),
    },
    OFFICIAL_FEEDS.find((f) => f.id === 'bank-of-england-news'),
    { now },
  );
  assert.equal(rel(mas, 'singapore'), 'regional');
  assert.equal(rel(art('Bank of Montreal profit beats estimates'), 'montreal'), null);
  /* The city itself, and its own exchange, still count. */
  assert.equal(
    rel(art('Toronto Stock Exchange halts trading in a listed miner'), 'toronto'),
    'city',
  );
  assert.equal(rel(art('Toronto housing market slows as rates bite'), 'toronto'), 'city');
});

test('multi-exchange listing clauses are stripped (observed live)', () => {
  const brookfield = art(
    'Brookfield Announces Listing of New Security',
    'The notes will be listed on the New York Stock Exchange and the Toronto Stock Exchange under the symbol BNJ.',
  );
  assert.notEqual(rel(brookfield, 'new-york'), 'city');
  assert.notEqual(rel(brookfield, 'toronto'), 'city');
  const vz = art(
    'Verizon declares quarterly dividend',
    'Verizon Communications Inc. (NYSE, Nasdaq: VZ) declared a dividend.',
    { tickers: ['VZ'] },
  );
  assert.equal(rel(vz, 'new-york'), 'company');
});

test('benchmark indices naming an exchange are regional; BOVESPA notation is a listing (observed live)', () => {
  assert.equal(
    rel(
      art('S&P/TSX Composite Index Edges up Mid-Morning As Base Metals And Utilities Rally'),
      'toronto',
    ),
    'regional',
  );
  assert.equal(
    rel(
      art('Embraer (BOVESPA:EMBR3) Stock Gets Fair Value Boost On Higher Pricing Assumptions'),
      'sao-paulo',
    ),
    null,
  );
  assert.equal(rel(art('TSX ends higher as bank stocks rally'), 'toronto'), 'city');
  assert.equal(rel(art('Ibovespa climbs as São Paulo stocks rally'), 'sao-paulo'), 'city');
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

test('a long list of exchanges does not keep the ticker pattern busy', async () => {
  const { stripListingNotation } = await import('../src/lib/city-news/classify.js');
  assert.equal(
    stripListingNotation('BlackRock (NYSE:BLK) grew').replace(/\s+/g, ' '),
    'BlackRock grew',
  );
  const start = Date.now();
  stripListingNotation(`NYSE${',BOVESPA'.repeat(3000)}`);
  assert.ok(Date.now() - start < 1000);
});
