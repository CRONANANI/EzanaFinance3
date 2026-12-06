/**
 * Monte Carlo goal simulation (Dec 6 2026), used by the Portfolio workspace. Monthly
 * lognormal-free arithmetic model kept from the original tool: each month the value grows
 * by r ~ Normal(mean/12, vol/sqrt(12)) and then the contribution is added. A seeded
 * generator makes a run reproducible. Outputs come only from the simulated paths: the
 * true median (not the mean), percentile bands per year, a terminal histogram and the
 * share of paths that reach the goal. Assumptions are the reader's inputs, not forecasts.
 */

/** Small fast seeded generator (mulberry32). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rand) {
  const u = 1 - rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export const LIMITS = { runs: [100, 10000], years: [1, 60] };

export function simulate({
  start,
  monthly = 0,
  years,
  mean,
  vol,
  goal,
  runs = 2000,
  seed = 20261206,
}) {
  const s0 = Math.max(0, Number(start) || 0);
  const c = Number(monthly) || 0;
  const y = Math.min(LIMITS.years[1], Math.max(LIMITS.years[0], Math.round(Number(years) || 0)));
  const n = Math.min(LIMITS.runs[1], Math.max(LIMITS.runs[0], Math.round(Number(runs) || 0)));
  const m = (Number(mean) || 0) / 12;
  const sd = Math.max(0, Number(vol) || 0) / Math.sqrt(12);
  const rand = rng(seed);
  const byYear = Array.from({ length: y + 1 }, () => new Float64Array(n));
  for (let i = 0; i < n; i += 1) {
    let v = s0;
    byYear[0][i] = v;
    for (let k = 1; k <= y * 12; k += 1) {
      v = Math.max(0, v * (1 + m + sd * normal(rand)) + c);
      if (k % 12 === 0) byYear[k / 12][i] = v;
    }
  }
  const bands = byYear.map((arr, year) => {
    const sorted = Array.from(arr).sort((a, b) => a - b);
    return {
      year,
      p10: quantile(sorted, 0.1),
      p25: quantile(sorted, 0.25),
      p50: quantile(sorted, 0.5),
      p75: quantile(sorted, 0.75),
      p90: quantile(sorted, 0.9),
    };
  });
  const terminal = Array.from(byYear[y]).sort((a, b) => a - b);
  const g = Number(goal);
  const hit = Number.isFinite(g) ? terminal.filter((v) => v >= g).length : null;
  return {
    runs: n,
    years: y,
    contributed: s0 + c * 12 * y,
    median: quantile(terminal, 0.5),
    p10: quantile(terminal, 0.1),
    p90: quantile(terminal, 0.9),
    probability: hit != null ? hit / n : null,
    bands,
    histogram: histogram(terminal, 24),
  };
}

/** Equal-width bins between the 1st and 99th percentile; the tails fold into the ends. */
export function histogram(sorted, bins = 24) {
  if (!sorted.length) return [];
  const lo = quantile(sorted, 0.01);
  const hi = quantile(sorted, 0.99);
  const width = hi > lo ? (hi - lo) / bins : 1;
  const out = Array.from({ length: bins }, (_, i) => ({
    from: lo + i * width,
    to: lo + (i + 1) * width,
    count: 0,
  }));
  for (const v of sorted) {
    const i = Math.min(bins - 1, Math.max(0, Math.floor((v - lo) / width)));
    out[i].count += 1;
  }
  return out;
}
