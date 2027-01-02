/**
 * What prices did around a dated event, and how closely two prices moved (Jan 2 2027).
 *
 *   eventStudyMonthly   change from the month before an event to set months after it
 *   eventStudyDaily     the same on trading days, from the last close before the event
 *   correlateMonthly    Pearson correlation of monthly log changes, never of price levels
 *   rollingCorrelation  the same over the latest 24, 36 and 60 months
 *
 * A month without a price stays missing: it is not carried forward, not filled and not zero, and a change is
 * worked out only between two months that follow each other. Two prices for one month is an error in the data
 * and throws. `asOf` drops everything after a month, for a study of what was known then. A change after an event
 * is a description. It is not what the event caused. Pure. Tested in scripts/check-sonar-commodity-shocks.mjs.
 */
export const EVENT_STUDY_VERSION = 'event-study-v1';
export const OFFSETS = [0, 1, 3, 6, 12];
export const SESSIONS = [1, 5, 20, 60, 120];
/* Trading days before the event, for what the price was already doing. */
export const PRIOR = 20;
/* Settings of the method, and no promise about what a sample of that size proves. */
export const MIN_CHANGES = 12;
export const STEADY_CHANGES = 36;
export const WINDOWS = [24, 36, 60];

const num = (x) => typeof x === 'number' && Number.isFinite(x);

export function monthIndex(period) {
  if (typeof period !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period))
    throw new Error('Invalid YYYY-MM period');
  const [y, m] = period.split('-').map(Number);
  return y * 12 + m - 1;
}
export const monthOf = (i) =>
  `${Math.floor(i / 12)}-${String((((i % 12) + 12) % 12) + 1).padStart(2, '0')}`;

/** @param {{ period: string, price: number|null }[]} rows */
export function monthlyMap(rows, { asOf = null } = {}) {
  const end = asOf ? monthIndex(asOf) : Infinity;
  const map = new Map();
  for (const { period, price } of rows || []) {
    const i = monthIndex(period);
    if (i > end) continue;
    if (map.has(i)) throw new Error('Duplicate month; resolve source revision first');
    map.set(i, num(price) ? price : null);
  }
  return map;
}

/** Change in points from month to month, only between months that follow each other. */
export function monthlyDifferences(rows, { asOf = null } = {}) {
  const map = monthlyMap(rows, { asOf });
  const out = new Map();
  for (const [i, v] of map) if (num(v) && num(map.get(i - 1))) out.set(i, v - map.get(i - 1));
  return out;
}

/** Log change of each month on the month just before it. A price of zero or less has none. */
export function monthlyLogChanges(rows, o) {
  const prices = monthlyMap(rows, o);
  const out = new Map();
  for (const [i, p] of prices) {
    const before = prices.get(i - 1);
    if (num(p) && p > 0 && num(before) && before > 0) out.set(i, Math.log(p / before));
  }
  return out;
}

/**
 * @param {string} event  the event's month. The baseline is the average of the month before it
 * @returns {{ status: 'complete'|'partial'|'missing-baseline', baseline, baselinePeriod, points }}
 */
export function eventStudyMonthly(rows, event, offsets = OFFSETS, o) {
  const prices = monthlyMap(rows, o);
  const at = monthIndex(event);
  const baseline = prices.get(at - 1);
  const baselinePeriod = monthOf(at - 1);
  if (!num(baseline) || baseline <= 0)
    return { status: 'missing-baseline', baseline: baseline ?? null, baselinePeriod, points: [] };
  const points = offsets.map((offset) => {
    if (!Number.isInteger(offset)) throw new Error('Invalid month offset');
    const price = prices.get(at + offset);
    const valid = num(price) && price >= 0;
    return {
      offset,
      period: monthOf(at + offset),
      price: valid ? price : null,
      changePct: valid ? 100 * (price / baseline - 1) : null,
      index: valid ? (100 * price) / baseline : null,
    };
  });
  return {
    status: points.every((p) => p.price != null) ? 'complete' : 'partial',
    baseline,
    baselinePeriod,
    points,
  };
}

/** Highest and lowest monthly average from the event month to `months` later, out of those on record. */
export function extremesMonthly(rows, event, months = 12, o) {
  const s = eventStudyMonthly(
    rows,
    event,
    Array.from({ length: months + 1 }, (_, i) => i),
    o,
  );
  const got = s.points.filter((p) => p.price != null);
  if (!got.length) return null;
  const pick = (f) => got.reduce((a, b) => (f(b.price, a.price) ? b : a));
  return {
    high: pick((a, b) => a > b),
    low: pick((a, b) => a < b),
    missing: s.points.length - got.length,
  };
}

/**
 * @param {{ date: string, price: number|null }[]} rows  daily closes
 * @param {string} event  the day it became public. The baseline is the last close before that day
 */
export function eventStudyDaily(rows, event, offsets = SESSIONS, { asOf = null } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(event))) throw new Error('Invalid YYYY-MM-DD date');
  const seen = new Set();
  const days = (rows || [])
    .filter((r) => r?.date && (!asOf || r.date <= asOf))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const r of days) {
    if (seen.has(r.date)) throw new Error('Duplicate day; resolve source revision first');
    seen.add(r.date);
  }
  const traded = days.filter((r) => num(r.price));
  const before = traded.filter((r) => r.date < event).at(-1);
  if (!before || before.price <= 0)
    return { status: 'missing-baseline', baseline: null, baselineDate: null, points: [] };
  const after = traded.filter((r) => r.date >= event);
  /* What the price had already done, which a rise or fall afterwards says nothing about. */
  const then = traded.filter((r) => r.date < event).at(-1 - PRIOR);
  const points = offsets.map((offset) => {
    if (!Number.isInteger(offset) || offset < 1) throw new Error('Invalid session offset');
    const r = after[offset - 1];
    return {
      offset,
      date: r?.date || null,
      price: r ? r.price : null,
      changePct: r ? 100 * (r.price / before.price - 1) : null,
    };
  });
  return {
    status: points.every((p) => p.price != null) ? 'complete' : 'partial',
    baseline: before.price,
    baselineDate: before.date,
    priorPct: then?.price > 0 ? 100 * (before.price / then.price - 1) : null,
    points,
  };
}

const none = (n, missing, status) => ({ r: null, n, missing, status });

/** Correlation of two series' monthly log changes over the months both have. */
export function correlateMonthly(
  aRows,
  bRows,
  /* `second: 'difference'` for a rate, which moves by points and can be zero or below. */
  { from, to, minN = MIN_CHANGES, asOf = null, second = 'log' } = {},
) {
  if (!Number.isInteger(minN) || minN < 3) throw new Error('Invalid minimum n');
  const a = monthlyLogChanges(aRows, { asOf });
  const b =
    second === 'difference'
      ? monthlyDifferences(bRows, { asOf })
      : monthlyLogChanges(bRows, { asOf });
  const start = monthIndex(from);
  const end = monthIndex(to);
  if (start > end) throw new Error('Invalid range');
  const dates = [...a.keys()].filter((i) => i >= start && i <= end && b.has(i));
  const n = dates.length;
  const missing = end - start + 1 - n;
  if (n < minN) return none(n, missing, 'insufficient-sample');
  const pairs = dates.map((i) => [a.get(i), b.get(i)]);
  const mx = pairs.reduce((s, p) => s + p[0], 0) / n;
  const my = pairs.reduce((s, p) => s + p[1], 0) / n;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (const [x, y] of pairs) {
    cov += (x - mx) * (y - my);
    vx += (x - mx) ** 2;
    vy += (y - my) ** 2;
  }
  /* A constant price leaves a rounding error and not a variance. */
  if (!(vx > 1e-18 && vy > 1e-18)) return none(n, missing, 'constant-series');
  const raw = cov / Math.sqrt(vx * vy);
  if (!Number.isFinite(raw)) return none(n, missing, 'invalid-result');
  return {
    r: Math.max(-1, Math.min(1, raw)),
    n,
    missing,
    from,
    to,
    frequency: 'monthly',
    method: 'pearson-on-log-price-changes',
    status: n < STEADY_CHANGES ? 'limited-sample' : 'descriptive',
  };
}

/** The same measure over trailing windows that end in month `to`. */
export function rollingCorrelation(aRows, bRows, { to, windows = WINDOWS, minN, asOf } = {}) {
  const end = monthIndex(to);
  return windows.map((months) => ({
    months,
    ...correlateMonthly(aRows, bRows, { from: monthOf(end - months + 1), to, minN, asOf }),
  }));
}
