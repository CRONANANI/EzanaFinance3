/**
 * Trailing earnings a share as they were known on a date, and what a price change is made of
 * (Phase V-B, Dec 28 2026).
 *
 * A price is trailing earnings a share times the multiple paid for them, so a change in price splits
 * exactly into a change in each. Three rules keep it honest:
 *
 *   as known     earnings count from the day the filing could be read, never from the quarter's end.
 *                No estimate is used: today's forecasts say nothing about what was expected then
 *   price only   dividends are not in it. A return that includes them is refused
 *   arithmetic   it says what the price change is made of. It does not say why anyone traded
 *
 * Pure. Tested in scripts/check-sonar-methods.mjs.
 */
export const EARNINGS_BASE_VERSION = 'earnings-base-v1';
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const DAY = 864e5;
const gap = (a, b) => (new Date(a) - new Date(b)) / DAY;
const plus = (d, n) => new Date(new Date(d).getTime() + n * DAY).toISOString().slice(0, 10);
/* A filing is read a few days after the date on its cover. Without one, the legal deadline. */
const AFTER_COVER = 5;
const DEADLINE = { quarter: 45, year: 75 };

/**
 * @param {Array} rows  sec_fundamentals: net_income (quarter, annual) and shares_outstanding (instant,
 *   dated by the filing's cover)
 * @returns {Array<{ periodEnd, knownFrom, netIncome, shares, eps }>} newest first
 */
export function earningsBase(rows) {
  const q = new Map();
  const y = new Map();
  const covers = [];
  for (const r of rows || []) {
    const end = String(r.period_end).slice(0, 10);
    const v = num(r.value);
    if (v == null) continue;
    if (r.concept === 'net_income')
      (r.period_type === 'annual' ? y : r.period_type === 'quarter' ? q : new Map()).set(end, v);
    else if (r.concept === 'shares_outstanding' && v > 0) covers.push({ date: end, shares: v });
  }
  /* The fourth quarter is the year less the three quarters the company reported. */
  for (const [end, v] of y) {
    if (q.has(end)) continue;
    const inside = [...q].filter(([d]) => gap(end, d) > 20 && gap(end, d) < 300);
    if (inside.length === 3) q.set(end, v - inside.reduce((s, [, x]) => s + x, 0));
  }
  const ends = [...q.keys()].sort().reverse();
  const out = [];
  for (let i = 0; i + 3 < ends.length; i += 1) {
    const four = ends.slice(i, i + 4);
    if (gap(four[0], four[3]) > 290) continue;
    const cover = covers
      .filter((c) => gap(c.date, four[0]) >= 0 && gap(c.date, four[0]) <= 100)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!cover) continue;
    const netIncome = four.reduce((s, d) => s + q.get(d), 0);
    out.push({
      periodEnd: four[0],
      knownFrom: cover.date
        ? plus(cover.date, AFTER_COVER)
        : plus(four[0], y.has(four[0]) ? DEADLINE.year : DEADLINE.quarter),
      netIncome,
      shares: cover.shares,
      eps: netIncome / cover.shares,
    });
  }
  return out;
}

/** The latest trailing figure a reader could have had on a date. */
export const knownOn = (base, date) =>
  (base || [])
    .filter((b) => b.knownFrom <= date)
    .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0] || null;

/**
 * @param {{ base, from: string, to: string, priceReturn: number, basis?: 'price'|'total' }} q
 * @returns {{ status, earnings?, multiple?, start?, end?, why? }}
 */
export function decomposePrice({ base, from, to, priceReturn, basis = 'price' }) {
  const no = (status, why) => ({ status, why });
  if (!from || !to || num(priceReturn) == null)
    return no('missing', 'a price change with its dates');
  if (basis !== 'price') return no('incompatible', 'the return includes dividends');
  const a = knownOn(base, from);
  const b = knownOn(base, to);
  if (!a || !b) return no('missing', 'trailing earnings known at both dates');
  if (a.eps <= 0 || b.eps <= 0)
    return no('incompatible', 'earnings were a loss at one of the dates, so there is no multiple');
  if (b.shares / a.shares > 1.35 || b.shares / a.shares < 0.74)
    return no('incompatible', 'the share count changed too much, as in a split or a merger');
  const earnings = b.eps / a.eps - 1;
  return {
    status: 'measured',
    priceReturn,
    earnings,
    multiple: (1 + priceReturn) / (1 + earnings) - 1,
    same: a.periodEnd === b.periodEnd,
    start: a,
    end: b,
  };
}
