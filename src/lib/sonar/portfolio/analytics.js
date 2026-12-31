/**
 * Deterministic portfolio statistics for Sonar (Dec 27 2026). Pure: no I/O, no model.
 *
 * Reuses the app's one definition of each measure: alignment, covariance, beta, correlation and
 * tail risk from lib/quants/risk.js; mean, stdev and quantile from lib/quants/metrics.js;
 * snapshot and allocation from lib/portfolio-research/model.js. What is new here is only what
 * those did not cover: benchmark fit, rolling statistics on an account series, a correlation
 * matrix, exact attribution from trades, and fixed-weight replays.
 *
 * METHODS documents every measure once: how, from what, the minimum observations, and limits.
 */
import {
  alignHoldings,
  beta,
  correlation,
  covariance,
  drawdownEpisodes,
  portfolioRisk,
} from '../../quants/risk.js';
import { TRADING_DAYS, mean, stdev } from '../../quants/metrics.js';
import { riskAdjusted } from './regress.js';
import { PERIODS, cleanSeries } from '../../portfolio-research/model.js';
import { windowEnd, windowStart } from './period.js';

export const MIN_OBS = 20;
export const MIN_ANNUAL = 252;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const r = (x, d = 6) => (isNum(x) ? Number(x.toFixed(d)) : null);
const ann = (sd) => (isNum(sd) ? sd * Math.sqrt(TRADING_DAYS) : null);

export const METHODS = {
  return: 'Last value over first value, minus one, on days both series have a close.',
  correlation: `Pearson correlation of daily returns, never of prices. Needs ${MIN_OBS} shared days.`,
  beta: 'Covariance of daily returns with the benchmark, over the benchmark’s variance. A past average, not a rule for any one day.',
  r2: 'Correlation squared: the share of daily variation a straight line on the benchmark explains.',
  trackingError: `Standard deviation of daily active returns, times the square root of ${TRADING_DAYS}.`,
  volatility: `Sample standard deviation of daily returns, times the square root of ${TRADING_DAYS}.`,
  drawdown: 'Largest fall from a running peak in the period.',
  downside: 'Root mean square of negative daily returns, annualized.',
  var95: 'The 5th percentile of daily returns over the window, as a loss. History only.',
  riskShare:
    'Weight times covariance with the portfolio, over portfolio variance. Shares sum to one; a negative share offsets risk. Cash has none.',
  effective: 'One over the sum of squared weights: how many equal positions the weights are worth.',
  replay:
    'Fixed weights replayed over past daily returns, reset daily. No trading costs, taxes or cash interest. Not your account’s history.',
  attribution:
    'Each holding’s change in value plus sales less purchases in the period, over the starting account value.',
};

/** Account series against a benchmark over one period. `points` are { day, value }. */
export function benchmarkStudy(points, closes, period, riskFree = null) {
  const port = cleanSeries((points || []).map((p) => ({ at: p.day, value: p.value })));
  if (port.length < 2) return { status: 'none', reason: 'no history', observations: 0 };
  const bench = new Map((closes || []).map((c) => [c.date, c.close]));
  const both = port.filter((p) => bench.get(p.day) > 0);
  const days = both.map((p) => p.day);
  const start = windowStart(days, period);
  const end = windowEnd(days, period);
  const shared = both.filter((p) => start && p.day >= start && (!end || p.day <= end));
  const n = shared.length - 1;
  /* A page's period needs two days; one session or one week is what was asked for. */
  if (n < (PERIODS.includes(period) ? 2 : 1))
    return { status: 'none', reason: 'no shared days with the benchmark', observations: 0 };
  const pr = [];
  const br = [];
  for (let i = 1; i <= n; i += 1) {
    pr.push(shared[i].value / shared[i - 1].value - 1);
    br.push(bench.get(shared[i].day) / bench.get(shared[i - 1].day) - 1);
  }
  const b0 = bench.get(shared[0].day);
  const series = shared.map((p) => ({
    day: p.day,
    portfolio: r(p.value / shared[0].value - 1),
    benchmark: r(bench.get(p.day) / b0 - 1),
  }));
  const last = series[n];
  const out = {
    status: n >= MIN_OBS ? 'ok' : 'short',
    from: shared[0].day,
    to: shared[n].day,
    observations: n,
    portfolioReturn: last.portfolio,
    benchmarkReturn: last.benchmark,
    activeReturn: r(last.portfolio - last.benchmark),
    series,
  };
  if (n < MIN_OBS) return out;
  const corr = correlation(pr, br);
  const active = pr.map((x, i) => x - br[i]);
  const te = ann(stdev(active));
  const dd = (key) =>
    drawdownEpisodes(
      series.map((s) => ({ date: s.day, equity: 1 + s[key] })),
      1,
    )[0]?.depth ?? 0;
  const win = n >= 84 ? 42 : n >= 42 ? 21 : null;
  const rolling = [];
  if (win)
    for (let e = win; e <= n; e += 1) {
      const a = pr.slice(e - win, e);
      const b = br.slice(e - win, e);
      rolling.push({
        day: shared[e].day,
        correlation: r(correlation(a, b), 4),
        beta: r(beta(a, b), 4),
      });
    }
  return {
    ...out,
    correlation: r(corr, 4),
    beta: r(beta(pr, br), 4),
    r2: corr == null ? null : r(corr * corr, 4),
    trackingError: r(te),
    /* Annualized mean active return over tracking error; only with a quarter of data. */
    informationRatio: te > 0 && n >= 63 ? r((mean(active) * TRADING_DAYS) / te, 3) : null,
    volatility: r(ann(stdev(pr))),
    benchmarkVolatility: r(ann(stdev(br))),
    downsideDeviation: r(ann(Math.sqrt(mean(pr.map((x) => Math.min(x, 0) ** 2))))),
    maxDrawdown: r(dd('portfolio')),
    benchmarkMaxDrawdown: r(dd('benchmark')),
    /* Only when the question needs it: excess of a dated risk-free rate, same days. */
    ...(riskFree
      ? {
          adjusted: riskAdjusted({
            dates: shared.map((p) => p.day),
            returns: pr,
            bench: br,
            riskFree,
          }),
        }
      : {}),
    rolling,
    rollingWindow: win,
  };
}

/** Holdings-level risk plus the correlation matrix and an annualized covariance matrix. */
export function riskStudy({ holdings, cash, series, benchmark }) {
  const report = portfolioRisk({ holdings, cash, series, benchmark });
  if (report.empty)
    return {
      status: 'none',
      reason: report.tooShort ? 'short' : 'no prices',
      skipped: report.skipped || [],
    };
  const a = alignHoldings({ holdings, series, benchmark });
  const order = report.holdings.map((h) => h.ticker);
  const at = new Map(a.usable.map((u, i) => [u.ticker, a.rets[i]]));
  const pairs = [];
  const corr = order.map((x, i) =>
    order.map((y, j) => {
      if (i === j) return 1;
      const c = r(correlation(at.get(x), at.get(y)), 3);
      if (i < j && c != null) pairs.push({ a: x, b: y, c });
      return c;
    }),
  );
  const cov = order.map((x) =>
    order.map((y) => r(covariance(at.get(x), at.get(y)) * TRADING_DAYS, 6)),
  );
  pairs.sort((p, q) => q.c - p.c);
  return {
    status: 'ok',
    ...report,
    matrix: { tickers: order, corr, cov },
    closest: pairs.slice(0, 3),
    least: pairs.slice(-3).reverse(),
  };
}

/** How well each benchmark explains the account series, best fit first. */
export function benchmarkFits(points, closesBy, period) {
  return Object.entries(closesBy)
    .map(([symbol, closes]) => ({ symbol, s: benchmarkStudy(points, closes, period) }))
    .filter((x) => x.s.status === 'ok' && x.s.r2 != null)
    .map(({ symbol, s }) => ({
      symbol,
      r2: s.r2,
      correlation: s.correlation,
      beta: s.beta,
      trackingError: s.trackingError,
      observations: s.observations,
    }))
    .sort((x, y) => y.r2 - x.r2);
}

/**
 * Exact contribution of each holding to a mock account's return over [from, to]: the account
 * has no deposits or withdrawals, so the contributions add up to its return.
 * closes: { TICKER: [{date, close}] }.
 */
export function attribution({ trades, closes, from, to, startValue }) {
  if (!(startValue > 0) || !trades?.length) return null;
  const priceOn = (t, day) => {
    let p = null;
    for (const c of closes[t] || []) {
      if (c.date > day) break;
      p = c.close;
    }
    return p;
  };
  const by = new Map();
  for (const t of trades) {
    const day = String(t.created_at).slice(0, 10);
    const k = String(t.ticker || '').toUpperCase();
    const qty = Number(t.quantity);
    if (!k || !(qty > 0) || day > to) continue;
    const s = t.trade_type === 'buy' ? 1 : -1;
    const row = by.get(k) || { ticker: k, q0: 0, q1: 0, flow: 0 };
    if (day <= from) row.q0 += s * qty;
    else row.flow += s * Number(t.total_amount ?? qty * Number(t.price));
    row.q1 += s * qty;
    by.set(k, row);
  }
  const rows = [];
  const missing = [];
  for (const x of by.values()) {
    const eps = (q) => (Math.abs(q) < 1e-9 ? 0 : q);
    const q0 = eps(x.q0);
    const q1 = eps(x.q1);
    if (!q0 && !q1 && !x.flow) continue;
    const p0 = q0 ? priceOn(x.ticker, from) : 0;
    const p1 = q1 ? priceOn(x.ticker, to) : 0;
    if (p0 == null || p1 == null) {
      missing.push(x.ticker);
      continue;
    }
    const gain = q1 * p1 - q0 * p0 - x.flow;
    rows.push({ ticker: x.ticker, gain: r(gain, 2), contribution: r(gain / startValue) });
  }
  rows.sort((a, b) => a.contribution - b.contribution);
  return { rows, missing, total: r(rows.reduce((s, x) => s + x.contribution, 0)), from, to };
}

/** At most 80 evenly spaced points, first and last kept: enough for a panel-width line. */
export function thin(list, max = 80) {
  if (list.length <= max) return list;
  const out = [];
  for (let i = 0; i < max; i += 1) out.push(list[Math.round((i * (list.length - 1)) / (max - 1))]);
  return out;
}
