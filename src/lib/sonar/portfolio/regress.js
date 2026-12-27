/**
 * Regressions on daily returns: risk-adjusted performance, factor exposure and macroeconomic
 * sensitivity (Dec 27 2026). Pure.
 *
 * Everything is on returns or first differences, never on price or rate levels. Standard
 * errors are ordinary least squares; an estimate is called clear only when it is at least two
 * standard errors from zero. A coefficient describes how two series moved together over one
 * window; it does not say one caused the other.
 */
import { ols } from '../../quants/statarb.js';
import { TRADING_DAYS, mean, stdev } from '../../quants/metrics.js';

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const r = (x, d = 5) => (isNum(x) ? Number(x.toFixed(d)) : null);
export const MIN_REGRESSION = 120;
export const MIN_SHARPE = 60;

const fitOf = (y, cols) => {
  const f = ols(y, [y.map(() => 1), ...cols]);
  if (!f) return null;
  const m = mean(y);
  const sst = y.reduce((s, v) => s + (v - m) ** 2, 0);
  return { ...f, r2: sst > 0 ? 1 - f.ssr / sst : null };
};
const est = (f, i) => {
  const t = f.se[i] > 0 ? f.coef[i] / f.se[i] : null;
  return { value: r(f.coef[i]), se: r(f.se[i]), t: r(t, 2), clear: isNum(t) && Math.abs(t) >= 2 };
};

/**
 * Daily risk-free returns for each interval (dates[i], dates[i+1]], from an annual yield series
 * in percent. The yield used is the last one published on or before the interval's first day,
 * so nothing is read from the future, and it is compounded down to a trading day.
 */
export function riskFreeDaily(dates, observations) {
  const obs = (observations || [])
    .filter((o) => isNum(o.value))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!obs.length || obs[0].date > dates[0]) return null;
  let k = 0;
  return dates.slice(1).map((_, i) => {
    while (k + 1 < obs.length && obs[k + 1].date <= dates[i]) k += 1;
    return (1 + obs[k].value / 100) ** (1 / TRADING_DAYS) - 1;
  });
}

/**
 * Sharpe ratio and Jensen's alpha of a daily return series.
 * alpha: the intercept of (r - rf) on (rm - rf), times 252, with its standard error.
 */
export function riskAdjusted({ dates, returns, bench, riskFree, seriesId = 'DGS3MO' }) {
  const rf = riskFreeDaily(dates, riskFree);
  if (!rf) return { status: 'none', reason: 'no risk-free rate for these dates' };
  if (returns.length < MIN_SHARPE)
    return {
      status: 'none',
      reason: `needs ${MIN_SHARPE} trading days, ${returns.length} are recorded`,
    };
  const ex = returns.map((x, i) => x - rf[i]);
  const exB = bench.map((x, i) => x - rf[i]);
  const ann = Math.sqrt(TRADING_DAYS);
  const sharpe = (xs) => (stdev(xs) > 0 ? (mean(xs) / stdev(xs)) * ann : null);
  const f = fitOf(ex, [exB]);
  const a = f ? est(f, 0) : null;
  const n = ex.length;
  const s = sharpe(ex);
  return {
    status: 'ok',
    seriesId,
    observations: n,
    from: dates[0],
    to: dates.at(-1),
    averageRate: r(mean(rf) * TRADING_DAYS),
    excessAnnual: r(mean(ex) * TRADING_DAYS),
    sharpe: r(s, 2),
    /* Lo (2002), independent returns: how uncertain the ratio itself is. */
    sharpeError: r(Math.sqrt((1 + (s / ann) ** 2 / 2) / n) * ann, 2),
    benchmarkSharpe: r(sharpe(exB), 2),
    alpha: a && {
      value: r(a.value * TRADING_DAYS),
      se: r(a.se * TRADING_DAYS),
      t: a.t,
      clear: a.clear,
    },
    beta: f ? est(f, 1).value : null,
  };
}

/* ── factors ───────────────────────────────────────────────────────────── */

/** Each factor is the return of one liquid fund less another, so it can be held and checked.
 *  They stand in for the academic series; they are not the Fama-French factors. */
export const FACTOR_PROXIES = [
  { id: 'market', label: 'Market', long: 'SPY', short: null },
  { id: 'size', label: 'Size (small over large)', long: 'IWM', short: 'SPY' },
  { id: 'value', label: 'Value (over growth)', long: 'VTV', short: 'VUG' },
  { id: 'momentum', label: 'Momentum', long: 'MTUM', short: 'SPY' },
  { id: 'quality', label: 'Quality', long: 'QUAL', short: 'SPY' },
  { id: 'lowvol', label: 'Low volatility', long: 'USMV', short: 'SPY' },
];
export const FACTOR_TICKERS = [
  ...new Set(FACTOR_PROXIES.flatMap((f) => [f.long, f.short]).filter(Boolean)),
];

const returnsOn = (dates, closes) => {
  const m = new Map((closes || []).map((c) => [c.date, c.close]));
  const out = [];
  for (let i = 1; i < dates.length; i += 1) {
    const a = m.get(dates[i - 1]);
    const b = m.get(dates[i]);
    if (!(a > 0) || !(b > 0)) return null;
    out.push(b / a - 1);
  }
  return out;
};

/** @param {{ dates: string[], returns: number[], closes: Record<string, object[]> }} input */
export function factorExposure({ dates, returns, closes }) {
  if (returns.length < MIN_REGRESSION)
    return {
      status: 'none',
      reason: `needs ${MIN_REGRESSION} trading days, ${returns.length} are shared`,
    };
  const rets = Object.fromEntries(FACTOR_TICKERS.map((t) => [t, returnsOn(dates, closes[t])]));
  const used = FACTOR_PROXIES.filter((f) => rets[f.long] && (!f.short || rets[f.short]));
  if (!used.some((f) => f.id === 'market') || used.length < 3)
    return { status: 'none', reason: 'the factor funds have no price history for these dates' };
  const cols = used.map((f) =>
    f.short ? rets[f.long].map((x, i) => x - rets[f.short][i]) : rets[f.long],
  );
  const f = fitOf(returns, cols);
  if (!f) return { status: 'none', reason: 'the factors could not be separated' };
  return {
    status: 'ok',
    observations: returns.length,
    from: dates[0],
    to: dates.at(-1),
    r2: r(f.r2, 3),
    rows: used.map((x, i) => ({
      id: x.id,
      label: x.label,
      proxy: x.short ? `${x.long} less ${x.short}` : x.long,
      ...est(f, i + 1),
    })),
    missing: FACTOR_PROXIES.filter((x) => !used.includes(x)).map((x) => x.label),
  };
}

/* ── macroeconomic series ──────────────────────────────────────────────── */

/** unit: how one step is measured and stated. All from FRED, US government sources. */
export const MACRO_SERIES = [
  {
    id: 'DGS10',
    key: 'rates',
    label: '10-year Treasury yield',
    kind: 'diff',
    step: 0.1,
    says: 'a 0.10 point rise in the 10-year Treasury yield',
    re: /\b(interest rates?|rates?|yields?|fed|bond market)\b/i,
  },
  {
    id: 'T10YIE',
    key: 'inflation',
    label: '10-year expected inflation',
    kind: 'diff',
    step: 0.1,
    says: 'a 0.10 point rise in 10-year expected inflation',
    re: /\binflation\b/i,
  },
  {
    id: 'DTWEXBGS',
    key: 'dollar',
    label: 'Broad US dollar index',
    kind: 'pct',
    step: 0.01,
    says: 'a 1% rise in the US dollar',
    re: /\b(dollar|currenc\w+|fx|exchange rates?)\b/i,
  },
  {
    id: 'DCOILWTICO',
    key: 'oil',
    label: 'WTI crude oil',
    kind: 'pct',
    step: 0.05,
    says: 'a 5% rise in the oil price',
    re: /\b(oil|commodit\w+|energy prices?)\b/i,
  },
];

/**
 * Each series on its own beside the market, so a rate move is not credited with what the
 * whole market did that day. Days either series misses are left out, not filled.
 */
export function macroSensitivity({ dates, returns, bench, series }) {
  const rows = [];
  const missing = [];
  for (const m of MACRO_SERIES) {
    const at = new Map(
      (series[m.id] || []).filter((o) => isNum(o.value)).map((o) => [o.date, o.value]),
    );
    const y = [];
    const mk = [];
    const x = [];
    for (let i = 1; i < dates.length; i += 1) {
      const a = at.get(dates[i - 1]);
      const b = at.get(dates[i]);
      if (!isNum(a) || !isNum(b) || (m.kind === 'pct' && !(a > 0 && b > 0))) continue;
      y.push(returns[i - 1]);
      mk.push(bench[i - 1]);
      x.push(m.kind === 'pct' ? b / a - 1 : b - a);
    }
    const f = y.length >= MIN_REGRESSION ? fitOf(y, [mk, x]) : null;
    if (!f) {
      missing.push(m.label);
      continue;
    }
    const e = est(f, 2);
    rows.push({
      id: m.id,
      key: m.key,
      label: m.label,
      says: m.says,
      effect: r(e.value * m.step),
      error: r(e.se * m.step),
      t: e.t,
      clear: e.clear,
      observations: y.length,
      latest: [...at.keys()].sort().at(-1),
    });
  }
  return rows.length
    ? { status: 'ok', rows, missing, from: dates[0], to: dates.at(-1) }
    : { status: 'none', reason: 'the economic series have no history for these dates', missing };
}
