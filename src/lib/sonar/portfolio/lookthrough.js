/**
 * What the portfolio owns once its funds are opened up (Dec 27 2026). Pure.
 *
 * Fund contents come from the newest public N-PORT filing stored for the fund, largest
 * positions first and bounded, so every result carries how much of each fund, and of the
 * portfolio, it covers. The uncovered part is always shown as uncovered, never spread over
 * what was found.
 *
 * Country is the issuer's country as the fund filed it, and for a company held directly the
 * country of its business address at the SEC. Neither is where the company earns its revenue;
 * that is not stored, and no US listing is taken to mean US revenue.
 */
import { fundKind } from './universe.js';

const r = (x, d = 6) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const COUNTRY = {
  US: 'United States',
  CN: 'China',
  JP: 'Japan',
  IN: 'India',
  CA: 'Canada',
  GB: 'United Kingdom',
  KR: 'South Korea',
  TW: 'Taiwan',
  DE: 'Germany',
  FR: 'France',
  CH: 'Switzerland',
  AU: 'Australia',
  NL: 'Netherlands',
  IE: 'Ireland',
  BR: 'Brazil',
  SE: 'Sweden',
  DK: 'Denmark',
  HK: 'Hong Kong',
  IT: 'Italy',
  ES: 'Spain',
  ZA: 'South Africa',
  SA: 'Saudi Arabia',
  MX: 'Mexico',
  SG: 'Singapore',
  KY: 'Cayman Islands',
  BM: 'Bermuda',
  IL: 'Israel',
  LU: 'Luxembourg',
  TH: 'Thailand',
  ID: 'Indonesia',
};
/** Where the ISO code is a place of registration more often than of business. */
const REGISTRATION = new Set(['KY', 'BM', 'IE', 'LU', 'JE', 'CW', 'PA', 'LR', 'MH']);
const ASSET = {
  EC: 'Equity',
  EP: 'Equity',
  'DEPOSITORY RECEIPT': 'Equity',
  UNITS: 'Equity',
  DBT: 'Bonds',
  'ABS-MBS': 'Bonds',
  'ABS-CBDO': 'Bonds',
  'ABS-O': 'Bonds',
  'ABS-APCP': 'Bonds',
  STIV: 'Cash equivalents',
  RA: 'Cash equivalents',
};
const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
const ranked = (m, key) =>
  [...m]
    .map(([k, weight]) => ({ [key]: k, weight: r(weight) }))
    .sort((a, b) => b.weight - a.weight);

/**
 * @param {object} input
 *   positions: [{ ticker, name, type, sector, value }]
 *   funds: { FUND: { reportDate, rows: [{ ticker, name, pct, country, asset }] } }
 *   sectorOf: sector by ticker, for constituents as well as holdings
 *   homeOf: { T: 'US' } business-address country by ticker
 */
export function lookThrough({ positions, funds = {}, sectorOf = {}, homeOf = {} }) {
  const invested = positions.reduce((s, p) => s + p.value, 0);
  if (!(invested > 0)) return { status: 'none', reason: 'no holdings' };
  const company = new Map();
  const sector = new Map();
  const asset = new Map();
  const country = new Map();
  const kinds = [];
  const detail = [];
  const missing = [];
  const unknownHome = [];
  let sectorSeen = 0;
  let countrySeen = 0;
  let assetSeen = 0;
  const directOf = new Map();
  for (const p of positions) {
    const w = p.value / invested;
    const kind = fundKind(p);
    if (!kind) {
      add(company, p.ticker || p.name, w);
      add(directOf, p.ticker || p.name, w);
      add(asset, 'Equity', w);
      assetSeen += w;
      const s = p.sector || sectorOf[p.ticker];
      if (s) {
        add(sector, s, w);
        sectorSeen += w;
      }
      const c = homeOf[p.ticker];
      if (c) {
        add(country, c, w);
        countrySeen += w;
      } else unknownHome.push(p.ticker || p.name);
      continue;
    }
    kinds.push({ ticker: p.ticker, weight: r(w), ...kind });
    const f = funds[p.ticker];
    if (!f?.rows?.length) {
      missing.push(p.ticker);
      continue;
    }
    let got = 0;
    for (const x of f.rows) {
      const part = (w * x.pct) / 100;
      if (!(part > 0)) continue;
      got += x.pct / 100;
      const a = ASSET[String(x.asset || '').toUpperCase()] || null;
      if (a) {
        add(asset, a, part);
        assetSeen += part;
      }
      if (x.ticker && a !== 'Bonds') add(company, x.ticker, part);
      const s = a === 'Bonds' ? null : sectorOf[x.ticker];
      if (s) {
        add(sector, s, part);
        sectorSeen += part;
      }
      if (x.country) {
        add(country, x.country, part);
        countrySeen += part;
      }
    }
    detail.push({ ticker: p.ticker, reportDate: f.reportDate, covered: r(Math.min(1, got)) });
  }
  const companies = ranked(company, 'ticker').map((c) => ({
    ...c,
    direct: r(directOf.get(c.ticker) || 0),
    viaFunds: r(c.weight - (directOf.get(c.ticker) || 0)),
  }));
  /* Direct holdings that are materially larger once the funds are opened. */
  const hidden = companies.filter((c) => c.direct > 0 && c.viaFunds >= 0.005);
  return {
    status: 'ok',
    funds: detail,
    kinds,
    missing,
    companies: companies.slice(0, 12),
    hidden: hidden.slice(0, 5),
    sectors: ranked(sector, 'sector'),
    assets: ranked(asset, 'asset'),
    countries: ranked(country, 'code')
      .map((c) => ({
        ...c,
        name: COUNTRY[c.code] || c.code,
        registration: REGISTRATION.has(c.code),
      }))
      .slice(0, 14),
    coverage: { sector: r(sectorSeen), country: r(countrySeen), asset: r(assetSeen) },
    unknownHome,
    dates: [...new Set(detail.map((d) => d.reportDate))].sort(),
  };
}

/** Overlap between every pair of funds: the sum of the smaller weight in each shared company. */
export function fundMatrix(positions, funds) {
  const ids = positions.map((p) => p.ticker).filter((t) => funds[t]?.rows?.some((x) => x.ticker));
  if (ids.length < 2) return null;
  const maps = ids.map((t) => {
    const m = new Map();
    for (const x of funds[t].rows) if (x.ticker) add(m, x.ticker, x.pct / 100);
    return m;
  });
  return {
    tickers: ids,
    share: ids.map((_, i) =>
      ids.map((__, j) => {
        if (i === j) return 1;
        let s = 0;
        for (const [t, w] of maps[i]) if (maps[j].has(t)) s += Math.min(w, maps[j].get(t));
        return r(s, 4);
      }),
    ),
  };
}
