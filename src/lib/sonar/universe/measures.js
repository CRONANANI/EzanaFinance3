/**
 * The same figure for many companies, and what a group of them looks like (Phase VII-B, Dec 29 2026).
 *
 * Every measure is one equation on the newest fiscal year a company has filed, beside the year before it. A
 * figure a company did not file is empty and is never zero. A group is described twice, because the two answers
 * differ: the middle company, where each counts once, and all of them added together, where the large ones lead.
 * Each line says how many companies it rests on. Ratios are never averaged. No market value is stored for a
 * group, so nothing is weighted by it.
 *
 * Pure. Expected values are worked out by hand in scripts/check-sonar-universe.mjs.
 */
import { ok, pct, points, signed } from '../scenario/figures.js';

export const MEASURES_VERSION = 'universe-measures-v1';
export const CONCEPTS = [
  'revenue',
  'gross_profit',
  'operating_income',
  'net_income',
  'operating_cash_flow',
  'capex',
];
const DAY = 864e5;
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / DAY;
const div = (a, b) => (ok(a) && ok(b) && b > 0 ? a / b : null);
const grow = (a, b) => (ok(a) && ok(b) && b > 0 ? a / b - 1 : null);
const less = (a, b) => (ok(a) && ok(b) ? a - b : null);

/**
 * One record a company: the newest fiscal year, and the one a year before it.
 * @param {Array<{ ticker, concept, period_end, value }>} rows  yearly figures
 * @param {Array<{ ticker, name? }>} members
 * @param {{ contracts?, positions?, congress?, disclosures?, now? }} x  what else was read, by ticker
 */
export function companyRecords(rows, members, x = {}) {
  const by = new Map();
  for (const r of rows || []) {
    const v = Number(r.value);
    if (r.value == null || !Number.isFinite(v)) continue;
    const t = by.get(r.ticker) || new Map();
    const end = String(r.period_end).slice(0, 10);
    t.set(end, { ...(t.get(end) || {}), [r.concept]: r.concept === 'capex' ? Math.abs(v) : v });
    by.set(r.ticker, t);
  }
  const today = (x.now || new Date()).getTime();
  return members.map((m) => {
    const years = [...(by.get(m.ticker) || new Map())]
      .filter(([, y]) => y.revenue > 0)
      .sort((a, b) => b[0].localeCompare(a[0]));
    const [end, now] = years[0] || [];
    const prior = end && years.find(([d]) => days(end, d) > 340 && days(end, d) < 390);
    /* A company that has not filed a year for eighteen months has stopped, or changed how it files. */
    const old = end && (today - Date.parse(end)) / DAY > 550;
    return {
      ticker: m.ticker,
      name: m.name || m.ticker,
      end: end || null,
      before: prior?.[0] || null,
      now: old ? null : now || null,
      prior: old ? null : prior?.[1] || null,
      why: !end
        ? 'no yearly results on file'
        : old
          ? `newest yearly results are from ${end}`
          : null,
      contracts: x.contracts?.[m.ticker] || null,
      positions: x.positions?.[m.ticker] || null,
      congress: x.congress?.[m.ticker] || null,
      disclosures: x.disclosures?.[m.ticker] || [],
    };
  });
}

/* get: one company. parts: [numerator, denominator], for all of them added together. panel: what it reads. */
const M = (id, label, re, get, x) => ({
  id,
  label,
  re,
  get,
  text: pct,
  panel: 'universe',
  parts: null,
  minus: 0,
  floor: 0,
  ...x,
});
const margin = (r, k) => div(r?.[k], r?.revenue);
const free = (r) => less(r?.operating_cash_flow, r?.capex);
export const MEASURES = [
  M(
    'revenue_growth',
    'Revenue growth',
    /\b(?:growth|growing|grow|grew|revenues?|sales|fastest|slowest)\b/i,
    (r) => grow(r.now?.revenue, r.prior?.revenue),
    {
      text: signed,
      parts: (r) => [r.now?.revenue, r.prior?.revenue],
      minus: 1,
      floor: 5e7,
      says: 'revenue of the last fiscal year against the year before',
    },
  ),
  M(
    'operating_margin',
    'Operating margin',
    /\b(?:margins?|profitab\w+|profits?|efficien\w+)\b/i,
    (r) => margin(r.now, 'operating_income'),
    {
      parts: (r) => [r.now?.operating_income, r.now?.revenue],
      says: 'operating income over revenue',
    },
  ),
  M(
    'margin_change',
    'Change in operating margin',
    /\bmargins?\b/i,
    (r) => less(margin(r.now, 'operating_income'), margin(r.prior, 'operating_income')),
    { text: points, says: 'operating margin less the margin a year before' },
  ),
  M('gross_margin', 'Gross margin', /\bgross\b/i, (r) => margin(r.now, 'gross_profit'), {
    parts: (r) => [r.now?.gross_profit, r.now?.revenue],
    says: 'gross profit over revenue',
  }),
  M(
    'capex_share',
    'Capital spending, share of revenue',
    /\b(?:cap-?ex|capital (?:spending|expenditures?|investment|intensity)|invest(?:ing|ment)|spending)\b/i,
    (r) => margin(r.now, 'capex'),
    { parts: (r) => [r.now?.capex, r.now?.revenue], says: 'capital spending over revenue' },
  ),
  M(
    'capex_growth',
    'Growth in capital spending',
    /\b(?:cap-?ex|capital (?:spending|expenditures?))\b/i,
    (r) => grow(r.now?.capex, r.prior?.capex),
    {
      text: signed,
      parts: (r) => [r.now?.capex, r.prior?.capex],
      minus: 1,
      says: 'capital spending against the year before',
    },
  ),
  M(
    'fcf_margin',
    'Free cash flow, share of revenue',
    /\b(?:cash|fcf)\b/i,
    (r) => div(free(r.now), r.now?.revenue),
    {
      parts: (r) => [free(r.now), r.now?.revenue],
      says: 'cash from operations less capital spending, over revenue',
    },
  ),
  M(
    'federal_share',
    'Federal commitments against revenue',
    /\b(?:government|federal|contracts?|contractors?|procurement|agenc\w+)\b/i,
    (r) => (r.contracts ? div(r.contracts.now, r.now?.revenue) : null),
    {
      panel: 'universeContracts',
      parts: (r) => (r.contracts ? [r.contracts.now, r.now?.revenue] : [null, null]),
      says: 'relative procurement scale: federal money committed in the last complete federal year against company revenue. It is not a share of revenue',
    },
  ),
  M(
    'federal_change',
    'Change in federal commitments',
    /\b(?:contracts?|contractors?|procurement|federal|government)\b/i,
    (r) => (r.contracts ? grow(r.contracts.now, r.contracts.before) : null),
    {
      panel: 'universeContracts',
      text: signed,
      parts: (r) => (r.contracts ? [r.contracts.now, r.contracts.before] : [null, null]),
      minus: 1,
      says: 'federal commitments against the federal year before',
    },
  ),
  M(
    'share_change',
    'Shares held by the same managers',
    /\b(?:institution\w*|13f|funds?|managers?|ownership|positioning|holders?)\b/i,
    (r) => (r.positions && !r.positions.split ? grow(r.positions.now, r.positions.before) : null),
    {
      panel: 'universePositions',
      text: signed,
      says: 'shares held by managers that reported in both quarters, against the quarter before',
    },
  ),
  M(
    'congress_net',
    'Congressional purchases less sales, 12 months',
    /\b(?:congress\w*|senators?|politicians?|lawmakers?)\b/i,
    (r) => (r.congress ? r.congress.buys - r.congress.sells : null),
    {
      panel: 'universeCongress',
      text: (v) => (ok(v) ? `${v > 0 ? '+' : ''}${v}` : 'N/A'),
      unit: 'count',
      says: 'disclosed purchases less disclosed sales, counted and not sized',
    },
  ),
];
export const MEASURE = Object.fromEntries(MEASURES.map((m) => [m.id, m]));
export const BASIC_MEASURES = [
  'revenue_growth',
  'operating_margin',
  'margin_change',
  'capex_share',
  'fcf_margin',
];
export const measuresAsked = (q) =>
  MEASURES.filter((m) => m.re.test(String(q || ''))).map((m) => m.id);
/* Two of these in one contrast ("sales grow while margins fall") are a question about a divergence. */
export const FIGURE_WORDS = [
  ['revenue', /\b(?:revenues?|sales|top line|growth)\b/i],
  ['margin', /\bmargins?\b/i],
  ['earnings', /\b(?:earnings|profits?|net income|eps)\b/i],
  ['cash', /\b(?:cash(?: flow)?|fcf)\b/i],
  ['capex', /\b(?:cap-?ex|capital spending)\b/i],
  ['contracts', /\b(?:contracts?|awards?|procurement|commitments)\b/i],
  ['owners', /\b(?:institution\w*|funds|managers|13f)\b/i],
];

export function quantile(xs, q) {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return null;
  const at = (s.length - 1) * q;
  const lo = Math.floor(at);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo);
}
export const median = (xs) => quantile(xs, 0.5);

/** At least this many companies, and this share of those eligible, before a group is called by its name. */
export const LEAST_COMPANIES = 5;
export const LEAST_SHARE = 0.5;

/** One measure over the group: the middle company, all together, the middle half, and who is missing. */
export function groupStatistic(id, records, { eligible = records.length } = {}) {
  const m = MEASURE[id];
  const have = records.map((r) => ({ r, v: m.get(r) })).filter((x) => ok(x.v));
  const v = have.map((x) => x.v);
  /* Added together only over companies that have both halves, or the two would be of different companies. */
  const both = m.parts
    ? records.map((r) => m.parts(r)).filter(([a, b]) => ok(a) && ok(b) && b > 0)
    : [];
  const total = both.reduce((s, [a, b]) => [s[0] + a, s[1] + b], [0, 0]);
  return {
    id,
    label: m.label,
    companies: v.length,
    eligible,
    middle: median(v),
    low: quantile(v, 0.25),
    high: quantile(v, 0.75),
    together: both.length ? total[0] / total[1] - m.minus : null,
    enough: v.length >= LEAST_COMPANIES,
    wide: v.length >= LEAST_SHARE * eligible,
    missing: records.filter((r) => !have.some((x) => x.r === r)).map((r) => r.ticker),
  };
}

/** The group in order of one measure. Small companies are left out of a growth order, and that is said. */
export function ranked(id, records, { lowest = false, top = 8 } = {}) {
  const m = MEASURE[id];
  const have = records.map((r) => ({ r, v: m.get(r) })).filter((x) => ok(x.v));
  const use = have.filter((x) => !m.floor || x.r.prior?.revenue >= m.floor);
  return {
    rows: use.sort((a, b) => (lowest ? a.v - b.v : b.v - a.v)).slice(0, top),
    of: use.length,
    small: have.length - use.length,
    missing: records.length - have.length,
    floor: m.floor,
  };
}

/* Figures that say something about each other. A level and its own change are one subject, so they are no pair. */
const SUBJECT = {
  revenue_growth: 'sales',
  operating_margin: 'margin',
  margin_change: 'margin',
  gross_margin: 'margin',
  capex_share: 'spending',
  capex_growth: 'spending',
  fcf_margin: 'cash',
  federal_share: 'government',
  federal_change: 'government',
  share_change: 'owners',
};
/** The first two figures a question names that are about different things, or null. */
export function pairOf(ids) {
  const first = (ids || []).find((id) => SUBJECT[id]);
  const second = (ids || []).find((id) => SUBJECT[id] && SUBJECT[id] !== SUBJECT[first]);
  return first && second ? [first, second] : null;
}
