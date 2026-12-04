/**
 * Pure query construction and quota planning for city news ingestion (Dec 4 2026).
 * No I/O: scripts/check-city-news.mjs tests every function here.
 */
import { CITIES } from '@/config/cityNewsSources';
import { CITY_EVIDENCE, NATIONAL } from './evidence.js';

/* GDELT asks for at most one request every 5 seconds per IP. */
export const GDELT_SPACING_MS = 6000;
/* Units of GDELT work per ingestion run (one request each). 10 x 6 s = 60 s of a 300 s run. */
export const GDELT_UNITS_PER_RUN = 10;
export const GDELT_MAX_RECORDS = 75;

/* Marketaux free plan: 100 requests a day shared with every other Ezana feature that uses it.
   City news takes a bounded slice, overridable with CITY_NEWS_MARKETAUX_DAILY_CALLS. */
export const MARKETAUX_DEFAULT_DAILY_CALLS = 20;
export const MARKETAUX_CALLS_PER_RUN = 2;
/* Finnhub free plan: 60 calls a minute. City news uses at most 6 a run. */
export const FINNHUB_CALLS_PER_RUN = 6;
/* Official feeds are fetched at most once an hour each. */
export const RSS_MIN_INTERVAL_MS = 60 * 60 * 1000;

const FIN_GROUP =
  '(stocks OR shares OR market OR markets OR bank OR banks OR economy OR investors OR inflation OR earnings OR exchange OR bonds)';

const quote = (t) => `"${String(t).replace(/"/g, '')}"`;
/* GDELT rejects very short phrases and needs OR groups in parentheses. */
const gdeltTerm = (t) => (String(t).length >= 4 ? quote(t) : null);
const orGroup = (terms) => {
  const list = [...new Set(terms.map(gdeltTerm).filter(Boolean))].slice(0, 8);
  if (!list.length) return null;
  return list.length === 1 ? list[0] : `(${list.join(' OR ')})`;
};

/** Work units: one per city (city-level discovery) and one per country (regional discovery). */
export function gdeltUnits() {
  const cities = Object.keys(CITY_EVIDENCE)
    .filter((id) => CITIES[id])
    .sort()
    .map((id) => ({ kind: 'city', id }));
  const countries = [...new Set(Object.values(CITIES).map((c) => c.countryCode))]
    .filter((cc) => NATIONAL[cc])
    .sort()
    .map((cc) => ({ kind: 'country', id: cc }));
  return [...cities, ...countries];
}

/** GDELT DOC query for a unit, or null when there is nothing safe to search for. */
export function buildGdeltQuery(unit) {
  let group = null;
  if (unit.kind === 'city') {
    const ev = CITY_EVIDENCE[unit.id];
    if (!ev) return null;
    const names = ev.ambiguous ? [] : ev.aliases;
    group = orGroup([...names, ...ev.institutions.filter((t) => t.length >= 4)]);
    if (!group && ev.ambiguous) {
      /* Ambiguous names are searched only together with their country. */
      const city = CITIES[unit.id];
      group = `${quote(ev.aliases[0])} ${quote(city.country)}`;
    }
  } else {
    const terms = (NATIONAL[unit.id] || []).filter((t) => !/^[A-Z0-9&/. -]+$/.test(t));
    group = orGroup(terms);
  }
  if (!group) return null;
  return `${group} ${FIN_GROUP} sourcelang:english`;
}

export function gdeltUrl(query, { timespan = '1d', maxRecords = GDELT_MAX_RECORDS } = {}) {
  const p = new URLSearchParams({
    query,
    mode: 'ArtList',
    format: 'json',
    sort: 'DateDesc',
    timespan,
    maxrecords: String(maxRecords),
  });
  return `https://api.gdeltproject.org/api/v2/doc/doc?${p.toString()}`;
}

/** The next `n` units after `cursor`, wrapping around. */
export function nextSlice(units, cursor, n) {
  if (!units.length) return { slice: [], cursor: 0 };
  const start = (((Number(cursor) || 0) % units.length) + units.length) % units.length;
  const slice = [];
  for (let i = 0; i < Math.min(n, units.length); i++) slice.push(units[(start + i) % units.length]);
  return { slice, cursor: (start + slice.length) % units.length };
}

/** Calls allowed now under a daily budget. */
export function callsAllowed({ day, callsToday }, { today, dailyBudget, perRun }) {
  const used = day === today ? Number(callsToday) || 0 : 0;
  return Math.max(0, Math.min(perRun, dailyBudget - used));
}

/** Marketaux units: one per country with a registered city (search narrows to market terms). */
export function marketauxUnits() {
  return [...new Set(Object.values(CITIES).map((c) => c.countryCode))]
    .filter((cc) => NATIONAL[cc])
    .sort();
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

/** Minutes needed to cycle every GDELT unit at the given cron cadence. */
export function gdeltCycleMinutes(cronMinutes = 15) {
  const runs = Math.ceil(gdeltUnits().length / GDELT_UNITS_PER_RUN);
  return runs * cronMinutes;
}
