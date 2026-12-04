/**
 * Retail sales calculations (Consumer Spending Trends). Pure.
 *
 * Series are monthly points [{ period: 'YYYY-MM', value }] of ONE category on ONE
 * adjustment basis; callers never mix seasonally adjusted and unadjusted points.
 * Every figure is nominal (current dollars): growth here is not real (inflation-adjusted)
 * spending growth. A comparison that needs a month that is not there returns null; gaps
 * are never filled.
 */

/** "2026-10" shifted by n months. */
export function shiftMonth(period, n) {
  const [y, m] = period.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

const pct = (cur, base) =>
  Number.isFinite(cur) && Number.isFinite(base) && base > 0 ? (cur / base - 1) * 100 : null;

/** Map period -> value, plus sorted periods. */
export function indexSeries(points) {
  const byPeriod = new Map();
  for (const p of points || []) {
    if (p && typeof p.period === 'string' && Number.isFinite(p.value))
      byPeriod.set(p.period, p.value);
  }
  return { byPeriod, periods: [...byPeriod.keys()].sort() };
}

/** Month-over-month % change at `period` (default: latest), or null without the prior month. */
export function mom(points, period) {
  const { byPeriod, periods } = indexSeries(points);
  const at = period || periods[periods.length - 1];
  if (!at) return null;
  return pct(byPeriod.get(at), byPeriod.get(shiftMonth(at, -1)));
}

/** Year-over-year % change at `period`, or null without the same month a year earlier. */
export function yoy(points, period) {
  const { byPeriod, periods } = indexSeries(points);
  const at = period || periods[periods.length - 1];
  if (!at) return null;
  return pct(byPeriod.get(at), byPeriod.get(shiftMonth(at, -12)));
}

/**
 * Three-month momentum: average of the latest three months against the average of the
 * three before, as a % change. Needs six consecutive months; otherwise null.
 */
export function momentum3(points, period) {
  const { byPeriod, periods } = indexSeries(points);
  const at = period || periods[periods.length - 1];
  if (!at) return null;
  const vals = [];
  for (let i = 0; i < 6; i++) {
    const v = byPeriod.get(shiftMonth(at, -i));
    if (!Number.isFinite(v)) return null;
    vals.push(v);
  }
  const recent = (vals[0] + vals[1] + vals[2]) / 3;
  const prior = (vals[3] + vals[4] + vals[5]) / 3;
  return pct(recent, prior);
}

/** Months missing between the first and last observation (gaps are shown, never filled). */
export function missingMonths(points) {
  const { byPeriod, periods } = indexSeries(points);
  if (periods.length < 2) return [];
  const out = [];
  for (let p = periods[0]; p < periods[periods.length - 1]; p = shiftMonth(p, 1)) {
    if (!byPeriod.has(p)) out.push(p);
  }
  return out;
}

/**
 * Per-category summary at the latest common month of the total series.
 * series: { [code]: points }. Returns rows with latest value, MoM, YoY, momentum and the
 * month each was observed (a category that lags carries its own month).
 */
export function summarize(series, categories) {
  return categories.map((c) => {
    const points = series[c.code] || [];
    const { byPeriod, periods } = indexSeries(points);
    const period = periods[periods.length - 1] || null;
    return {
      ...c,
      period,
      latest: period ? byPeriod.get(period) : null,
      mom: period ? mom(points, period) : null,
      yoy: period ? yoy(points, period) : null,
      momentum3: period ? momentum3(points, period) : null,
      observations: periods.length,
    };
  });
}

/** The category with the highest YoY at the given month (total excluded), or null. */
export function strongestYoy(rows, totalCode, period) {
  const pool = rows.filter(
    (r) => r.code !== totalCode && r.period === period && Number.isFinite(r.yoy),
  );
  if (!pool.length) return null;
  return pool.reduce((a, b) => (b.yoy > a.yoy ? b : a));
}
