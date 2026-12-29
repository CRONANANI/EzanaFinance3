/**
 * Page views beside reported sales, quarter by quarter (Phase VII, Dec 29 2026). Each quarter is set against the
 * same quarter a year before, so a season is not taken for a trend. A quarter with missing days is left out. Pure.
 */
import { correlation, correlationInterval } from './stats.js';

export const ATTENTION_VERSION = 'attention-sales-v1';
const DAY = 864e5;
const LEAST = 8;
const at = (rows, end, slack = 12) =>
  rows.find((r) => Math.abs(Date.parse(r.periodEnd) - Date.parse(end)) <= slack * DAY);
const yearBack = (d) => new Date(Date.parse(d) - 365 * DAY).toISOString().slice(0, 10);

/** @param {{ topics: Array<{ label, points: Array<{date, views}> }>, quarters: Array<{ periodEnd, revenue }> }} q */
export function attentionBesideSales({ topics = [], quarters = [] }) {
  const daily = new Map();
  for (const t of topics)
    for (const p of t.points || []) daily.set(p.date, (daily.get(p.date) || 0) + Number(p.views));
  const views = (end) => {
    let [sum, days] = [0, 0];
    for (let i = 0; i < 91; i += 1) {
      const v = daily.get(new Date(Date.parse(end) - i * DAY).toISOString().slice(0, 10));
      if (v != null) {
        sum += v;
        days += 1;
      }
    }
    return days >= 86 ? sum / days : null;
  };
  const rows = quarters
    .filter((q) => Number(q.revenue) > 0)
    .map((q) => {
      const before = at(quarters, yearBack(q.periodEnd));
      const [now, then] = [views(q.periodEnd), views(yearBack(q.periodEnd))];
      return {
        end: q.periodEnd,
        views: now,
        viewsGrowth: now > 0 && then > 0 ? now / then - 1 : null,
        salesGrowth: before && Number(before.revenue) > 0 ? q.revenue / before.revenue - 1 : null,
      };
    })
    .filter((r) => r.views != null || r.salesGrowth != null)
    .sort((a, b) => a.end.localeCompare(b.end));
  const both = rows.filter((r) => r.viewsGrowth != null && r.salesGrowth != null);
  const r =
    both.length >= LEAST
      ? correlation(
          both.map((x) => x.viewsGrowth),
          both.map((x) => x.salesGrowth),
        )
      : null;
  const dates = [...daily.keys()].sort();
  const last28 = [...daily.entries()].sort().slice(-28);
  const prior28 = [...daily.entries()].sort().slice(-56, -28);
  const avg = (xs) => (xs.length ? xs.reduce((s, [, v]) => s + v, 0) / xs.length : null);
  return {
    version: ATTENTION_VERSION,
    labels: topics.map((t) => t.label),
    from: dates[0] || null,
    to: dates.at(-1) || null,
    rows,
    compared: both.length,
    least: LEAST,
    correlation: r,
    interval: correlationInterval(r, both.length),
    recent:
      last28.length === 28 && prior28.length === 28
        ? { now: avg(last28), before: avg(prior28), change: avg(last28) / avg(prior28) - 1 }
        : null,
  };
}
