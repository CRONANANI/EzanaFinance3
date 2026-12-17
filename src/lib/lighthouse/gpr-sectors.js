/**
 * How US sectors moved when each geopolitical shock hit (Dec 16 2026).
 *
 * Source: Kenneth R. French Data Library, "12 Industry Portfolios [Daily]",
 * value-weighted daily returns (percent) for every NYSE, AMEX and NASDAQ stock
 * grouped into twelve industries, from July 1926. Public, free, updated
 * monthly with a short lag. Sector ETFs cannot cover 1991, this can.
 *
 * For each event in gpr-events.js:
 *   news day     the first trading day on or after `newsDate`; every
 *                industry's return that day, best and worst
 *   window       the news day and the next nine sessions (ten in all); the
 *                single largest one-day rise and fall of any industry in it
 * Across events: each industry's average news-day return, and how often it
 * was the best or worst on the day.
 *
 * Pure functions (parseFrenchDaily, computeEventSectors) are tested in
 * scripts/check-geopolitical-risk.mjs; loadEventSectors fetches and caches.
 */
import { GPR_EVENTS } from './gpr-events.js';

export const FRENCH_12_DAILY_URL =
  'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/12_Industry_Portfolios_daily_CSV.zip';
export const FRENCH_12_DETAILS_URL =
  'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/Data_Library/det_12_ind_port.html';

/* The library's twelve industries, in plain names (definitions per the
   details page). */
export const INDUSTRIES = {
  NoDur: { name: 'Consumer staples', note: 'Food, beverages, tobacco, apparel, toys' },
  Durbl: { name: 'Consumer durables', note: 'Cars, furniture, appliances' },
  Manuf: { name: 'Manufacturing', note: 'Machinery, aerospace, industrial goods' },
  Enrgy: { name: 'Energy', note: 'Oil, gas and coal' },
  Chems: { name: 'Chemicals', note: 'Chemicals and allied products' },
  BusEq: { name: 'Technology', note: 'Computers, software, electronic equipment' },
  Telcm: { name: 'Telecom', note: 'Telephone and television transmission' },
  Utils: { name: 'Utilities', note: 'Power and gas utilities' },
  Shops: { name: 'Retail', note: 'Wholesale, retail, some services' },
  Hlth: { name: 'Health care', note: 'Health care, medical equipment, drugs' },
  Money: { name: 'Finance', note: 'Banks, insurers, brokers' },
  Other: { name: 'Other', note: 'Mining, construction, transport, travel, business services' },
};

export const WINDOW_DAYS = 10;

const round = (v, d = 2) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const isoOf = (yyyymmdd) =>
  `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;

/**
 * Parse the library's daily CSV. Only the first table ("Average Value
 * Weighted Returns -- Daily") is read. Returns { codes, dates, rows } where
 * rows[i][k] is the percent return of codes[k] on dates[i] (ISO), or null
 * for the library's missing marker (-99.99 or -999).
 */
export function parseFrenchDaily(text) {
  const lines = String(text).split(/\r?\n/);
  let i = lines.findIndex((l) => /value\s+weighted/i.test(l));
  if (i < 0) i = -1;
  /* the header row follows: ",NoDur,Durbl,...". */
  let h = i + 1;
  while (h < lines.length && !/^\s*,/.test(lines[h])) h += 1;
  if (h >= lines.length) throw new Error('French daily file: no header row');
  const codes = lines[h]
    .split(',')
    .slice(1)
    .map((c) => c.trim());
  const dates = [];
  const rows = [];
  for (let j = h + 1; j < lines.length; j += 1) {
    const l = lines[j];
    const m = /^\s*(\d{8})\s*,(.*)$/.exec(l);
    if (!m) {
      if (dates.length) break; /* end of the first table */
      continue;
    }
    const vals = m[2].split(',').map((x) => {
      const v = Number(x.trim());
      return Number.isFinite(v) && v > -99 ? v : null;
    });
    dates.push(isoOf(m[1]));
    rows.push(vals);
  }
  if (!dates.length) throw new Error('French daily file: no rows');
  return { codes, dates, rows };
}

function rankDay(codes, row) {
  return codes
    .map((code, k) => ({ code, name: INDUSTRIES[code]?.name || code, ret: round(row[k]) }))
    .filter((s) => s.ret != null)
    .sort((a, b) => b.ret - a.ret);
}

/** Sector moves for every event; events past the data's last day are marked. */
export function computeEventSectors(data, events = GPR_EVENTS, windowDays = WINDOW_DAYS) {
  const { codes, dates, rows } = data;
  const last = dates[dates.length - 1];
  const out = events.map((e) => {
    const base = { month: e.month, newsDate: e.newsDate };
    const at = dates.findIndex((d) => d >= e.newsDate);
    if (at < 0) return { ...base, status: 'pending', dataThrough: last };
    const day = rankDay(codes, rows[at]);
    const end = Math.min(dates.length, at + windowDays);
    let spike = null;
    let drop = null;
    for (let i = at; i < end; i += 1) {
      rows[i].forEach((v, k) => {
        if (v == null) return;
        const hit = {
          code: codes[k],
          name: INDUSTRIES[codes[k]]?.name || codes[k],
          date: dates[i],
          ret: round(v),
        };
        if (!spike || v > spike.ret) spike = hit;
        if (!drop || v < drop.ret) drop = hit;
      });
    }
    return {
      ...base,
      status: end - at < windowDays ? 'partial' : 'ok',
      tradingDay: dates[at],
      sessions: end - at,
      day,
      best: day[0] || null,
      worst: day[day.length - 1] || null,
      spike,
      drop,
    };
  });

  /* Across events: average news-day return, times best and worst. */
  const priced = out.filter((e) => e.day?.length);
  const summary = codes
    .map((code) => {
      const rets = priced
        .map((e) => e.day.find((s) => s.code === code)?.ret)
        .filter((v) => v != null);
      return {
        code,
        name: INDUSTRIES[code]?.name || code,
        avg: rets.length ? round(rets.reduce((a, b) => a + b, 0) / rets.length) : null,
        events: rets.length,
        best: priced.filter((e) => e.best?.code === code).length,
        worst: priced.filter((e) => e.worst?.code === code).length,
      };
    })
    .filter((s) => s.avg != null)
    .sort((a, b) => b.avg - a.avg);

  return { events: out, summary, dataThrough: last, windowDays };
}

/* ── loader ─────────────────────────────────────────────────────────────── */

const TTL_MS = 24 * 60 * 60 * 1000;
let memo = null;

async function fetchFrenchText(url = FRENCH_12_DAILY_URL) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ezana.world research (contact via ezana.world)' },
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`French data library HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const { unzipSync, strFromU8 } = await import('fflate');
  const files = unzipSync(buf);
  const name = Object.keys(files).find((n) => /\.csv$/i.test(n));
  if (!name) throw new Error('French data library: no CSV in the zip');
  return strFromU8(files[name]);
}

/**
 * The computed sector moves, cached in memory for a day (the library
 * updates monthly). Returns { status: 'ok', ...computed } or
 * { status: 'error', error }.
 */
export async function loadEventSectors({ fetchText = fetchFrenchText } = {}) {
  if (process.env.NODE_ENV !== 'production' && process.env.GPR_DEV_FIXTURES === '1') {
    const { devFrenchText } = await import('./dev/gpr-fixture.js');
    fetchText = async () => devFrenchText(); // eslint-disable-line no-param-reassign
  } else if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  try {
    const parsed = parseFrenchDaily(await fetchText());
    const value = {
      status: 'ok',
      source: {
        name: 'Kenneth R. French Data Library, 12 Industry Portfolios (daily, value-weighted)',
        url: FRENCH_12_DETAILS_URL,
      },
      ...computeEventSectors(parsed),
    };
    memo = { at: Date.now(), value };
    return value;
  } catch (e) {
    console.warn(`[gpr/sectors] ${e?.message || e}`);
    /* Serve a stale copy rather than nothing if the library is briefly down. */
    if (memo) return memo.value;
    return { status: 'error', error: 'Sector returns could not be loaded.' };
  }
}
