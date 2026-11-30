/**
 * Return correlation for a set of stocks (Sonar 6.7 final, benchmark 02).
 *
 * Statistically basic and explicit, nothing more (rolling regimes, clustering and factor
 * adjustment are Sonar 6.8):
 *   - daily closes per ticker, aligned on the sessions every ticker traded (intersection;
 *     nothing is filled in);
 *   - daily log returns ln(c_t / c_{t-1}) between consecutive aligned sessions; a missing or
 *     non-positive close makes that return missing, never zero;
 *   - Pearson correlation per pair over the sessions where both returns exist, reported with
 *     its observation count; a pair below the minimum observation count has no coefficient;
 *   - a symmetric matrix with 1 on the diagonal; rebased closes (100 at the first aligned
 *     session) for the normalized-performance chart.
 * Never computed on price levels. Pure and deterministic.
 */

export const CORRELATION_VERSION = 'sonar-correlation-1';
/* About three months of sessions: fewer and a daily-return correlation is too noisy to state. */
export const MIN_OBSERVATIONS = 60;

/** Aligned closes on the sessions every ticker has: { dates, closes: { [t]: number[] } }. */
export function alignCloses(seriesByTicker = {}) {
  const tickers = Object.keys(seriesByTicker);
  if (!tickers.length) return { dates: [], closes: {} };
  const maps = Object.fromEntries(
    tickers.map((t) => [
      t,
      new Map(
        (seriesByTicker[t] || [])
          .filter((b) => b && b.date && Number.isFinite(Number(b.close)))
          .map((b) => [String(b.date).slice(0, 10), Number(b.close)]),
      ),
    ]),
  );
  const dates = [...maps[tickers[0]].keys()]
    .filter((d) => tickers.every((t) => maps[t].has(d)))
    .sort();
  return {
    dates,
    closes: Object.fromEntries(tickers.map((t) => [t, dates.map((d) => maps[t].get(d))])),
  };
}

/** Daily log returns; a non-positive or missing close gives a missing return (null). */
export function logReturns(closes = []) {
  const out = [];
  for (let i = 1; i < closes.length; i += 1) {
    const a = closes[i - 1];
    const b = closes[i];
    out.push(a > 0 && b > 0 ? Math.log(b / a) : null);
  }
  return out;
}

/** Pearson correlation over the indices where both values exist: { r, n }. */
export function pearson(x = [], y = []) {
  const xs = [];
  const ys = [];
  for (let i = 0; i < Math.min(x.length, y.length); i += 1)
    if (x[i] != null && y[i] != null && Number.isFinite(x[i]) && Number.isFinite(y[i])) {
      xs.push(x[i]);
      ys.push(y[i]);
    }
  const n = xs.length;
  if (n < 3) return { r: null, n };
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return { r: null, n };
  return { r: Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy))), n };
}

const std = (xs) => {
  const v = xs.filter((x) => x != null && Number.isFinite(x));
  if (v.length < 2) return null;
  const m = v.reduce((s, x) => s + x, 0) / v.length;
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
};

/**
 * The correlation matrix of daily log returns.
 * -> { tickers, matrix, counts, pairs (most alike first), observations, dates, rebased,
 *      stats: { [t]: { totalReturn, annualVol } }, insufficient }
 */
export function correlationMatrix(
  seriesByTicker = {},
  { minObservations = MIN_OBSERVATIONS } = {},
) {
  const { dates, closes } = alignCloses(seriesByTicker);
  const tickers = Object.keys(closes);
  const rets = Object.fromEntries(tickers.map((t) => [t, logReturns(closes[t])]));
  const matrix = tickers.map(() => tickers.map(() => null));
  const counts = tickers.map(() => tickers.map(() => 0));
  const pairs = [];
  tickers.forEach((a, i) => {
    matrix[i][i] = 1;
    counts[i][i] = rets[a].filter((v) => v != null).length;
    for (let j = i + 1; j < tickers.length; j += 1) {
      const b = tickers[j];
      const { r, n } = pearson(rets[a], rets[b]);
      const ok = r != null && n >= minObservations;
      matrix[i][j] = matrix[j][i] = ok ? r : null;
      counts[i][j] = counts[j][i] = n;
      pairs.push({ a, b, r: ok ? r : null, n });
    }
  });
  const ranked = pairs.filter((p) => p.r != null).sort((p, q) => q.r - p.r);
  const stats = Object.fromEntries(
    tickers.map((t) => {
      const c = closes[t];
      const s = std(rets[t]);
      return [
        t,
        {
          totalReturn: c.length >= 2 && c[0] > 0 ? c[c.length - 1] / c[0] - 1 : null,
          annualVol: s == null ? null : s * Math.sqrt(252),
        },
      ];
    }),
  );
  const rebased = Object.fromEntries(
    tickers.map((t) => [
      t,
      closes[t].map((v) => (closes[t][0] > 0 ? (v / closes[t][0]) * 100 : null)),
    ]),
  );
  const offDiag = ranked.map((p) => p.r);
  return {
    version: CORRELATION_VERSION,
    tickers,
    matrix,
    counts,
    pairs: ranked,
    insufficient: pairs.filter((p) => p.r == null),
    observations: Math.max(0, dates.length - 1),
    minObservations,
    dates: { from: dates[0] || null, to: dates[dates.length - 1] || null, all: dates },
    average: offDiag.length ? offDiag.reduce((s, v) => s + v, 0) / offDiag.length : null,
    stats,
    rebased,
  };
}
