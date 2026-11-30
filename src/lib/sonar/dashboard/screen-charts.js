/**
 * Screen charts (P0, Nov 30 2026): the visual layer of a Composer financial screen, read
 * only from the screen's own computed table (composer/analytics-server.js runScreen). For
 * every screened measure, a ranked bar series; for the first two, a scatter of one against
 * the other; and KPI tiles (companies passing, the median of each measure). A company
 * missing a value is left out of that chart and counted, never drawn as zero.
 *
 * Generic over measures: the semiconductor screen (operating margin, change in 13F
 * managers) and any other screen use the same code. Pure, deterministic.
 */

const CHARTABLE = new Set(['pct', 'count', 'x']);
const NOT_A_FILTER = new Set(['rank', 'earnings_yield', 'market_cap', 'revenue']);

const median = (vals) => {
  const v = [...vals].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** The measures a screen table can chart, in column order. */
export function screenMeasures(analysis) {
  return (analysis?.columns || []).filter((c) => CHARTABLE.has(c.unit) && !NOT_A_FILTER.has(c.key));
}

export function screenCharts(analysis) {
  const rows = Array.isArray(analysis?.table) ? analysis.table : [];
  const measures = screenMeasures(analysis);
  if (!rows.length || !measures.length) return null;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const bars = measures.map((m) => {
    const pts = rows
      .map((r) => ({ ticker: r.ticker, value: num(r[m.key]) }))
      .filter((p) => p.ticker && p.value != null)
      .sort((a, b) => b.value - a.value);
    return {
      key: m.key,
      label: m.label,
      unit: m.unit,
      points: pts,
      missing: rows.length - pts.length,
      max: pts.length ? Math.max(...pts.map((p) => Math.abs(p.value))) : 0,
    };
  });
  let scatter = null;
  if (measures.length >= 2) {
    const [x, y] = measures;
    const points = rows
      .map((r) => ({ ticker: r.ticker, x: num(r[x.key]), y: num(r[y.key]) }))
      .filter((p) => p.ticker && p.x != null && p.y != null);
    if (points.length >= 2) scatter = { x, y, points, missing: rows.length - points.length };
  }
  const kpis = [
    { id: 'passing', label: 'Companies passing', value: rows.length, unit: 'count' },
    ...bars.map((b) => ({
      id: `median:${b.key}`,
      label: `Median ${b.label.replace(/\s*\(.*\)$/, '').toLowerCase()}`,
      value: median(b.points.map((p) => p.value)),
      unit: b.unit,
      note: b.missing ? `${b.missing} without the value` : null,
    })),
  ];
  return { bars, scatter, kpis };
}

/** Linear map of a value into [0, size] over [min, max] (a flat range maps to the middle). */
export function scale(v, min, max, size) {
  if (max === min) return size / 2;
  return ((v - min) / (max - min)) * size;
}
