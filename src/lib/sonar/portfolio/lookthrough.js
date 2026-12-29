/**
 * What the portfolio owns once its funds are opened up (Dec 27 2026). Pure.
 *
 * Fund contents come from the newest public N-PORT filing stored for the fund, largest
 * positions first and bounded, so every result carries how much of each fund, and of the
 * portfolio, it covers. The uncovered part is always shown as uncovered, never spread over
 * what was found.
 *
 * A company is counted once, whichever way and in whichever share class it is held: directly, and through each fund.
 * `direct` and each of `through` are shares of invested value and add up to `weight`. They say how much is held and
 * not what could be lost.
 *
 *   covered      the part of a fund whose holdings were read
 *   cash         of that part, cash and short-term paper
 *   unmodelled   the rest of the fund. It is still owned, and what it is in is not known here
 *
 * Country is the issuer's country as the fund filed it, and for a company held directly the
 * country of its business address at the SEC. Neither is where the company earns its revenue;
 * that is not stored, and no US listing is taken to mean US revenue.
 */
import { issuerOf } from '../share-class.js';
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
  const throughOf = new Map();
  const classesOf = new Map();
  const owns = (t, w, fund) => {
    const id = issuerOf(t);
    add(company, id, w);
    if (fund) {
      if (!throughOf.has(id)) throughOf.set(id, new Map());
      add(throughOf.get(id), fund, w);
    } else add(directOf, id, w);
    if (!classesOf.has(id)) classesOf.set(id, new Set());
    classesOf.get(id).add(t);
  };
  for (const p of positions) {
    const w = p.value / invested;
    const kind = fundKind(p);
    if (!kind) {
      owns(p.ticker || p.name, w, null);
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
    let cash = 0;
    let named = 0;
    for (const x of f.rows) {
      const part = (w * x.pct) / 100;
      if (!(part > 0)) continue;
      got += x.pct / 100;
      const a = ASSET[String(x.asset || '').toUpperCase()] || null;
      if (a) {
        add(asset, a, part);
        assetSeen += part;
      }
      if (a === 'Cash equivalents') cash += x.pct / 100;
      /* A fund inside a fund is not a company, so it stays with what is not opened. */
      else if (x.ticker && a !== 'Bonds' && !fundKind({ ticker: x.ticker, name: x.name })) {
        owns(x.ticker, part, p.ticker);
        named += x.pct / 100;
      }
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
    const covered = Math.min(1, got);
    detail.push({
      ticker: p.ticker,
      reportDate: f.reportDate,
      weight: r(w),
      covered: r(covered),
      companies: r(Math.min(1, named)),
      cash: r(Math.min(1, cash)),
      unmodelled: r(1 - covered),
    });
  }
  const companies = ranked(company, 'ticker').map((c) => ({
    ...c,
    direct: r(directOf.get(c.ticker) || 0),
    viaFunds: r(c.weight - (directOf.get(c.ticker) || 0)),
    through: ranked(throughOf.get(c.ticker) || new Map(), 'fund'),
    ...(classesOf.get(c.ticker)?.size > 1 ? { classes: [...classesOf.get(c.ticker)].sort() } : {}),
  }));
  /* Money in funds whose contents were not read: the rest of an opened fund, and all of one with no filing. */
  const notOpened =
    detail.reduce((s, d) => s + d.weight * d.unmodelled, 0) +
    kinds.filter((k) => missing.includes(k.ticker)).reduce((s, k) => s + k.weight, 0);
  /* Direct holdings that are materially larger once the funds are opened. */
  const hidden = companies.filter((c) => c.direct > 0 && c.viaFunds >= 0.005);
  return {
    status: 'ok',
    funds: detail,
    kinds,
    missing,
    notOpened: r(notOpened),
    /* Held in more than one fund, or directly and in a fund. */
    shared: companies.filter((c) => c.through.length + Number(c.direct > 0) > 1).length,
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
    for (const x of funds[t].rows) if (x.ticker) add(m, issuerOf(x.ticker), x.pct / 100);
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

function shareInIndex(positions, funds, fund) {
  const total = positions.reduce((s, p) => s + p.value, 0);
  if (!(total > 0)) return null;
  const members = new Set(fund.rows.map((x) => x.ticker && issuerOf(x.ticker)).filter(Boolean));
  let v = 0;
  for (const p of positions) {
    const inside = fundKind(p) ? funds[p.ticker]?.rows || [] : null;
    if (inside)
      v += inside.reduce(
        (s, x) => s + (members.has(issuerOf(x.ticker)) ? (p.value * x.pct) / 100 : 0),
        0,
      );
    else if (members.has(issuerOf(p.ticker))) v += p.value;
  }
  return r(Math.min(1, v / total), 4);
}

/** A stored fund that tracks each benchmark. Others have no public filing on record here. */
export const INDEX_FUND = { SPY: 'VOO', QQQ: 'QQQ' };

/**
 * Sector weights of the portfolio, funds opened, beside those of an index.
 * `inIndex` is the share of invested value in companies the index also holds.
 * @param {{ look, fund: { reportDate, rows }|null, sectorOf, proxy: string|null, positions?, funds? }} x
 */
export function sectorsBesideIndex({ look, fund, sectorOf, proxy, positions = [], funds = {} }) {
  if (!proxy) return { status: 'none', reason: 'no fund that tracks this index is on file' };
  if (!fund?.rows?.length)
    return { status: 'none', reason: 'the index fund’s filing could not be read' };
  if (look?.status !== 'ok' || !look.sectors.length)
    return { status: 'none', reason: 'no holding has a recorded sector' };
  const index = new Map();
  for (const x of fund.rows)
    if (x.pct > 0 && sectorOf[x.ticker]) add(index, sectorOf[x.ticker], x.pct / 100);
  const covered = [...index.values()].reduce((a, b) => a + b, 0);
  /* Under this the gaps could be a gap in the data. */
  if (covered < 0.85)
    return { status: 'none', reason: 'too little of the index has a recorded sector' };
  const own = new Map(look.sectors.map((s) => [s.sector, s.weight]));
  const rows = [...new Set([...own.keys(), ...index.keys()])]
    .map((sector) => {
      const a = own.get(sector) || 0;
      const b = index.get(sector) || 0;
      return { sector, own: r(a), index: r(b), gap: r(a - b) };
    })
    .sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap));
  return {
    status: 'ok',
    proxy,
    reportDate: fund.reportDate,
    rows,
    inIndex: shareInIndex(positions, funds, fund),
    coverage: { own: look.coverage.sector, index: r(Math.min(1, covered)) },
  };
}
