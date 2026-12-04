/**
 * Pure query construction and quota planning for city news ingestion.
 * No I/O: scripts/check-city-news.mjs tests every function here.
 *
 * Dec 4 2026 (GDELT integration pass): GDELT discovery runs as curated query families per city
 * and per country on a fair, persistent schedule. Observed against the live API: every match is
 * full-text (a city named anywhere in the body counts), throttling comes back as HTTP 429 or
 * HTTP 200 plain text ("Please limit requests to one every 5 seconds"), and the throttle stays
 * in force for a while after a violation. Hence one request every 8 s, a stop on the first
 * throttle, and a cooldown before the next GDELT attempt (ingest.js).
 */
import { CITIES } from '@/config/cityNewsSources';
import { CITY_EVIDENCE, NATIONAL, nationalTerms } from './evidence.js';

export const GDELT_ENDPOINT = 'https://api.gdeltproject.org/api/v2/doc/doc';
export const GDELT_SPACING_MS = 8000;
/* GDELT work units per ingestion run (one request each). 12 x (8 s + latency) fits a 300 s run
   when nothing is throttled. */
export const GDELT_UNITS_PER_RUN = 12;
export const GDELT_MAX_RECORDS = 50;
/* Backoff ladder for a throttled request. Observed in production: Vercel's shared egress is often
   throttled before Ezana sends anything, and a 20 s retry was refused too; Ezana's macro sync,
   which backs off for up to a minute, does get through. The first throttle of a run walks the
   whole ladder (3 minutes at most); a later one gets only the first step. */
export const GDELT_THROTTLE_BACKOFF_MS = [30000, 60000, 90000];
/* After the ladder is exhausted, GDELT is left alone for this long (less than one cron interval,
   so the next run tries again; it only stops overlapping runs from piling on). */
export const GDELT_COOLDOWN_MS = 6 * 60 * 1000;
/* GDELT units per run once the backoff ladder has been used (keeps the run under 300 s). */
export const GDELT_UNITS_AFTER_BACKOFF = 6;

/* Marketaux free plan: 100 requests a day shared with every other Ezana feature that uses it.
   City news takes a bounded slice, overridable with CITY_NEWS_MARKETAUX_DAILY_CALLS. */
export const MARKETAUX_DEFAULT_DAILY_CALLS = 20;
export const MARKETAUX_CALLS_PER_RUN = 2;
/* Finnhub free plan: 60 calls a minute. City news uses at most 6 a run. */
export const FINNHUB_CALLS_PER_RUN = 6;
/* Official feeds are fetched at most once an hour each. */
export const RSS_MIN_INTERVAL_MS = 60 * 60 * 1000;

/* Prioritized financial centres: every family each cycle. The rest get two families a cycle. */
export const TIER1_CITIES = [
  'new-york',
  'london',
  'tokyo',
  'hong-kong',
  'singapore',
  'frankfurt',
  'toronto',
  'paris',
  'shanghai',
  'mumbai',
  'sydney',
  'dubai',
];

/* Registry cities with no marker on the world map (src/components/ui/world-map.tsx). Their
   drawer cannot be opened, so they get no GDELT queries; a test keeps this list in step with the
   map. Matches for them can still be stored from other providers' articles. */
export const CITIES_WITHOUT_MARKER = ['hamilton'];

/* Topic words that scope each family. */
const FAMILY_TERMS = {
  markets: ['stocks', 'shares', 'equities', 'index', 'trading', 'investors'],
  banking: ['bank', 'banks', 'banking', 'lender', 'lenders', 'asset manager'],
  commodities: ['commodities', 'oil', 'metals', 'gold', 'copper', 'natural gas'],
  corporate: ['shares', 'earnings', 'profit', 'revenue', 'acquisition', 'merger', 'deal'],
  'central-bank': ['interest rate', 'rates', 'inflation', 'monetary policy', 'rate decision'],
  macro: ['inflation', 'gdp', 'economy', 'unemployment', 'recession', 'retail sales'],
  'debt-currency': ['bond yields', 'government bonds', 'bonds', 'currency', 'exchange rate'],
  regulation: ['regulator', 'regulation', 'rules', 'fine', 'probe', 'watchdog'],
};
export const COUNTRY_FAMILIES = ['central-bank', 'macro', 'debt-currency', 'regulation'];
export const FAMILY_LABELS = {
  exchange: 'Stock exchanges and market bodies',
  markets: 'Equity markets',
  banking: 'Banking and financial institutions',
  commodities: 'Commodities and energy',
  corporate: 'Significant corporate developments',
  'central-bank': 'Central banks',
  macro: 'Macroeconomic announcements',
  'debt-currency': 'Sovereign debt and currency markets',
  regulation: 'Financial regulation',
};

/* Centres with a commodities specialty get that family. */
const COMMODITY_CITIES = new Set([
  'chicago',
  'london',
  'dubai',
  'singapore',
  'geneva',
  'johannesburg',
  'shanghai',
  'moscow',
  'lagos',
  'sao-paulo',
]);

/* National regulators for the regulation family (names long enough for GDELT). */
export const REGULATORS = {
  US: ['securities and exchange commission', 'commodity futures trading commission'],
  CA: [
    'canadian securities administrators',
    'office of the superintendent of financial institutions',
  ],
  GB: ['financial conduct authority', 'prudential regulation authority'],
  DE: ['bafin'],
  FR: ['autorité des marchés financiers'],
  CH: ['finma'],
  IE: ['central bank of ireland'],
  SE: ['finansinspektionen'],
  AE: ['securities and commodities authority'],
  IL: ['israel securities authority'],
  IN: ['securities and exchange board of india'],
  SG: ['monetary authority of singapore'],
  HK: ['securities and futures commission'],
  CN: ['china securities regulatory commission'],
  JP: ['financial services agency'],
  KR: ['financial supervisory service'],
  AU: ['australian securities and investments commission'],
  NZ: ['financial markets authority'],
  ZA: ['financial sector conduct authority'],
  NG: ['securities and exchange commission'],
  KE: ['capital markets authority'],
  BR: ['comissão de valores mobiliários'],
  CL: ['comisión para el mercado financiero'],
  PE: ['superintendencia del mercado de valores'],
  CO: ['superintendencia financiera'],
  AR: ['comisión nacional de valores'],
  RU: ['bank of russia'],
  ET: ['ethiopian capital market authority'],
  BM: ['bermuda monetary authority'],
};

const quote = (t) => `"${String(t).replace(/"/g, '').toLowerCase()}"`;
/* GDELT rejects short phrases and wants OR groups in parentheses. Acronyms are left out: they are
   short and, in full text, ambiguous. */
const usable = (t) => String(t).length >= 4 && !/^[A-Z0-9&/. -]+$/.test(String(t));
/* Phrases, and names with an apostrophe, ampersand, dot or hyphen, are quoted. */
const term = (t) => (/[\s'’&.-]/.test(t) ? quote(t) : String(t).toLowerCase());
export function orGroup(terms, max = 8) {
  const list = [...new Set(terms.filter(usable).map(term))].slice(0, max);
  if (!list.length) return null;
  return list.length === 1 ? list[0] : `(${list.join(' OR ')})`;
}

/** The city phrase GDELT searches on: the name, plus the country when the name is ambiguous. */
function cityAnchor(cityId) {
  const ev = CITY_EVIDENCE[cityId];
  const city = CITIES[cityId];
  if (!ev || !city) return null;
  const names = orGroup(ev.aliases, 3);
  if (!names) return null;
  return ev.ambiguous ? `${names} ${quote(city.country)}` : names;
}

/** Families for a city, in schedule order. */
export function cityFamilies(cityId) {
  const ev = CITY_EVIDENCE[cityId];
  if (!ev) return [];
  const fam = [];
  if (ev.institutions.some(usable)) fam.push('exchange');
  fam.push('markets');
  if (ev.companies.filter((c) => c.name.length >= 4).length >= 2) fam.push('corporate');
  fam.push('banking');
  if (COMMODITY_CITIES.has(cityId)) fam.push('commodities');
  return fam;
}

function countryName(cc) {
  return Object.values(CITIES).find((c) => c.countryCode === cc)?.country || null;
}

/** GDELT query for one unit { kind: 'city'|'country', id, family }, or null. */
export function buildGdeltQuery(unit) {
  if (unit?.kind === 'batch') return unit.query || null;
  let q = null;
  if (unit.kind === 'city') {
    const ev = CITY_EVIDENCE[unit.id];
    if (!ev) return null;
    const family = unit.family || cityFamilies(unit.id)[0];
    if (family === 'exchange') {
      q = orGroup(ev.institutions);
    } else if (family === 'corporate') {
      const names = orGroup(
        ev.companies.map((c) => c.name),
        6,
      );
      q = names ? `${names} ${orGroup(FAMILY_TERMS.corporate)}` : null;
    } else {
      const anchor = cityAnchor(unit.id);
      const words = FAMILY_TERMS[family];
      q = anchor && words ? `${anchor} ${orGroup(words)}` : null;
    }
  } else if (unit.kind === 'country') {
    const cc = unit.id;
    const family = unit.family || 'central-bank';
    if (family === 'central-bank') {
      const banks = nationalTerms(cc).filter((t) =>
        /bank|banco|banque|reserve|monetary|riksbank|bundesbank|copom/i.test(t),
      );
      const group = orGroup(banks.length ? banks : [countryName(cc)].filter(Boolean));
      q = group ? `${group} ${orGroup(FAMILY_TERMS['central-bank'])}` : null;
    } else if (family === 'regulation') {
      const regs = REGULATORS[cc];
      q = regs ? `${orGroup(regs)} ${orGroup(FAMILY_TERMS.regulation)}` : null;
    } else {
      const names = orGroup(
        (NATIONAL[cc] || []).filter((t) => !/bank|reserve|monetary/i.test(t)),
        4,
      );
      q = names ? `${names} ${orGroup(FAMILY_TERMS[family])}` : null;
    }
  }
  if (!q) return null;
  return `${q} sourcelang:english`;
}

/** GDELT DOC 2.0 ArtList URL, built with URLSearchParams. */
export function gdeltUrl(query, { timespan = '1d', maxRecords = GDELT_MAX_RECORDS } = {}) {
  const p = new URLSearchParams({
    query,
    mode: 'artlist',
    format: 'json',
    maxrecords: String(maxRecords),
    sort: 'datedesc',
    timespan,
  });
  return `${GDELT_ENDPOINT}?${p.toString()}`;
}

function countryCodes() {
  return [...new Set(Object.values(CITIES).map((c) => c.countryCode))]
    .filter((cc) => NATIONAL[cc])
    .sort();
}

/* Batched discovery. GDELT's per-IP throttle on Vercel's shared egress allows only a few requests
   per run (observed in production, Dec 4 2026), and the classifier assigns every article to every
   city anyway, so one request covers a family for several cities at once: an OR group of up to
   BATCH_TERMS phrases with maxrecords=250. */
export const GDELT_BATCH_MAX_RECORDS = 250;
const BATCH_TERMS = 9;

const chunk = (list, n) => {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
};

function markerCityIds() {
  const ids = Object.keys(CITY_EVIDENCE).filter(
    (id) => CITIES[id] && !CITIES_WITHOUT_MARKER.includes(id),
  );
  /* Tier-1 centres first so their terms lead each family's first batches. */
  return [
    ...TIER1_CITIES.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !TIER1_CITIES.includes(id)).sort(),
  ];
}

/** Batch units for a family: [{ kind: 'batch', family, cities, terms, query }]. */
function batchFamily(family, pairs, words, size = BATCH_TERMS) {
  /* pairs: [{ cityId, term }] in priority order; one term per (city, term) */
  const seen = new Set();
  const uniq = pairs.filter(
    (p) => usable(p.term) && !seen.has(p.term.toLowerCase()) && seen.add(p.term.toLowerCase()),
  );
  return chunk(uniq, size).map((group, i) => {
    const terms = group.map((g) => g.term);
    const head = orGroup(terms, size);
    const query = `${words ? `${head} ${orGroup(words)}` : head} sourcelang:english`;
    return {
      kind: 'batch',
      family,
      part: i + 1,
      cities: [...new Set(group.map((g) => g.cityId))],
      terms,
      query,
    };
  });
}

/**
 * The GDELT schedule (one cycle), as batched families. Order puts the families that most often
 * yield city-specific evidence first: exchanges, then equity markets, then corporate, then the
 * national families, then banking and commodities, then ambiguous-name cities one by one (their
 * name only counts next to the country, which cannot be expressed inside a batch).
 */
export function gdeltSchedule() {
  const ids = markerCityIds();
  const plain = ids.filter((id) => !CITY_EVIDENCE[id].ambiguous);
  const ambiguous = ids.filter((id) => CITY_EVIDENCE[id].ambiguous);
  const countries = countryCodes().filter((cc) => ids.some((id) => CITIES[id].countryCode === cc));

  const exchange = batchFamily(
    'exchange',
    ids.flatMap((id) => CITY_EVIDENCE[id].institutions.map((term) => ({ cityId: id, term }))),
  );
  const nameTerms = (list) =>
    list.flatMap((id) =>
      CITY_EVIDENCE[id].aliases.slice(0, 2).map((term) => ({ cityId: id, term })),
    );
  const markets = batchFamily('markets', nameTerms(plain), FAMILY_TERMS.markets);
  const corporate = batchFamily(
    'corporate',
    ids.flatMap((id) =>
      CITY_EVIDENCE[id].companies
        .filter((c) => usable(c.name))
        .slice(0, TIER1_CITIES.includes(id) ? 4 : 2)
        .map((c) => ({ cityId: id, term: c.name })),
    ),
    FAMILY_TERMS.corporate,
    7,
  );
  const banking = batchFamily('banking', nameTerms(plain), FAMILY_TERMS.banking);
  const commodities = batchFamily(
    'commodities',
    nameTerms(plain.filter((id) => COMMODITY_CITIES.has(id))),
    FAMILY_TERMS.commodities,
  );
  const ccPairs = (fn) =>
    countries.flatMap((cc) => fn(cc).map((term) => ({ cityId: `country:${cc}`, term })));
  const centralBanks = batchFamily(
    'central-bank',
    ccPairs((cc) =>
      nationalTerms(cc)
        .filter((t) => /bank|banco|banque|reserve|monetary|riksbank|bundesbank|copom/i.test(t))
        .slice(0, 2),
    ),
    FAMILY_TERMS['central-bank'],
    8,
  );
  const macro = batchFamily(
    'macro',
    ccPairs((cc) => [countryName(cc)].filter(Boolean)),
    FAMILY_TERMS.macro,
  );
  const debt = batchFamily(
    'debt-currency',
    ccPairs((cc) => [countryName(cc)].filter(Boolean)),
    FAMILY_TERMS['debt-currency'],
  );
  const regulation = batchFamily(
    'regulation',
    ccPairs((cc) => (REGULATORS[cc] || []).slice(0, 1)),
    FAMILY_TERMS.regulation,
    6,
  );
  /* Ambiguous-name cities: markets for all of them, plus banking (and commodities where it
     applies) for the tier-1 ones, each in its own unit with the country. */
  const single = (id, family) => ({
    kind: 'batch',
    family,
    part: 1,
    cities: [id],
    terms: CITY_EVIDENCE[id].aliases.slice(0, 1),
    query: buildGdeltQuery({ kind: 'city', id, family }),
  });
  const singles = ambiguous.flatMap((id) => {
    const fams = ['markets'];
    if (TIER1_CITIES.includes(id)) fams.push('banking');
    if (TIER1_CITIES.includes(id) && COMMODITY_CITIES.has(id)) fams.push('commodities');
    return fams.map((f) => single(id, f));
  });

  /* Interleave so a throttled day still reaches every family early in the cycle. */
  const lanes = [
    exchange,
    markets,
    corporate,
    centralBanks,
    banking,
    macro,
    singles,
    commodities,
    debt,
    regulation,
  ];
  const out = [];
  for (let r = 0; lanes.some((l) => l.length > r); r++)
    for (const l of lanes) if (l[r]) out.push(l[r]);
  return out;
}

/** Unit at an ever-increasing cursor (position in the cycle). */
export function unitAt(schedule, cursor) {
  const c = Math.max(0, Math.floor(Number(cursor) || 0));
  return schedule[c % schedule.length];
}

/** The next `n` units from the cursor and the cursor after them (the cursor only grows). */
export function nextGdeltUnits(cursor, n = GDELT_UNITS_PER_RUN, schedule = gdeltSchedule()) {
  const start = Math.max(0, Math.floor(Number(cursor) || 0));
  const units = [];
  for (let i = 0; i < n; i++) units.push(unitAt(schedule, start + i));
  return { units, cursor: start + n };
}

/**
 * Cadence at a cron interval when nothing is throttled: cycle length, and the longest gap between
 * two queries that cover any one tier-1 city.
 */
export function gdeltCadence(cronMinutes = 15, perRun = GDELT_UNITS_PER_RUN) {
  const schedule = gdeltSchedule();
  const units = schedule.length;
  const cycleMinutes = Math.ceil(units / perRun) * cronMinutes;
  let worst = 0;
  for (const id of TIER1_CITIES) {
    const hits = schedule.filter((u) => u.cities.includes(id)).length;
    worst = Math.max(worst, hits ? cycleMinutes / hits : Infinity);
  }
  return { units, cycleMinutes, tier1EveryMinutes: Math.round(worst) };
}

/* ── Marketaux / Finnhub rotation ──────────────────────────────────────── */

/** The next `n` items after `cursor`, wrapping around. */
export function nextSlice(items, cursor, n) {
  if (!items.length) return { slice: [], cursor: 0 };
  const start = (((Number(cursor) || 0) % items.length) + items.length) % items.length;
  const slice = [];
  for (let i = 0; i < Math.min(n, items.length); i++) slice.push(items[(start + i) % items.length]);
  return { slice, cursor: (start + slice.length) % items.length };
}

/** Calls allowed now under a daily budget. */
export function callsAllowed({ day, callsToday }, { today, dailyBudget, perRun }) {
  const used = day === today ? Number(callsToday) || 0 : 0;
  return Math.max(0, Math.min(perRun, dailyBudget - used));
}

/** Marketaux units: one per country with a registered city. */
export function marketauxUnits() {
  return countryCodes();
}

export function marketauxSearch(countryCode) {
  const cityIds = Object.keys(CITIES).filter((id) => CITIES[id].countryCode === countryCode);
  const terms = [];
  for (const id of cityIds) {
    const ev = CITY_EVIDENCE[id];
    if (!ev) continue;
    if (!ev.ambiguous) terms.push(...ev.aliases.slice(0, 1));
    terms.push(...ev.institutions.filter((t) => t.length >= 4).slice(0, 2));
  }
  terms.push(...(NATIONAL[countryCode] || []).filter((t) => t.length >= 6).slice(0, 2));
  return [...new Set(terms)]
    .slice(0, 8)
    .map((t) => (/\s/.test(t) ? `"${t}"` : t))
    .join(' | ');
}

/** Finnhub company-news covers US listings on the free plan: plain US symbols only. */
export function finnhubTickers() {
  const out = [];
  for (const [cityId, ev] of Object.entries(CITY_EVIDENCE)) {
    for (const c of ev.companies || []) {
      for (const t of c.tickers || []) {
        if (/^[A-Z]{1,5}$/.test(t)) out.push({ cityId, ticker: t, company: c.name });
      }
    }
  }
  const seen = new Set();
  return out.filter((x) => (seen.has(x.ticker) ? false : seen.add(x.ticker)));
}
