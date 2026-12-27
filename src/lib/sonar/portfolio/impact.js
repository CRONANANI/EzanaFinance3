/**
 * What a change would have done to THIS portfolio (Dec 27 2026). Pure.
 *
 * Every figure is a replay of fixed weights over past daily returns on days all of the
 * instruments traded, today's weights included, so before and after are measured the same way.
 * It is history, not a forecast: correlations and volatilities change.
 *
 * screenCandidates runs the staged screen and records how many instruments each stage left
 * out and why; a candidate is ranked by what it did for the reader's goal at one defined
 * allocation, never by its own correlation alone.
 */
import { alignHoldings, beta, correlation } from '../../quants/risk.js';
import { TRADING_DAYS, mean, stdev } from '../../quants/metrics.js';

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const r = (x, d = 5) => (isNum(x) ? Number(x.toFixed(d)) : null);
const ann = Math.sqrt(TRADING_DAYS);
export const MIN_SCREEN_OBS = 120;
/** The allocation every candidate is tested at: a tenth of the account, sold pro rata. */
export const TEST_SHARE = 0.1;
const MIN_DOLLAR_VOLUME = 5_000_000;

/** Daily returns of every instrument on the days they all share, plus the benchmark's. */
export function returnsPanel({ tickers, closes, benchmark }) {
  const a = alignHoldings({
    holdings: tickers.map((ticker) => ({ ticker, quantity: 1 })),
    series: closes,
    benchmark,
  });
  if (a.empty || !a.bench) return null;
  return {
    dates: a.dates,
    bench: a.bench,
    at: new Map(a.usable.map((u, i) => [u.ticker, a.rets[i]])),
    skipped: a.skipped,
    n: a.bench.length,
  };
}

/** Statistics of one set of ACCOUNT weights (cash is whatever they leave) on a panel. */
export function replayStats(weights, panel) {
  const w = Object.entries(weights).filter(([, x]) => Math.abs(x) > 1e-9);
  if (!w.length || w.some(([t]) => !panel.at.has(t))) return null;
  const daily = Array.from({ length: panel.n }, (_, i) =>
    w.reduce((s, [t, x]) => s + x * panel.at.get(t)[i], 0),
  );
  let v = 1;
  let peak = 1;
  let dd = 0;
  for (const x of daily) {
    v *= 1 + x;
    peak = Math.max(peak, v);
    dd = Math.min(dd, v / peak - 1);
  }
  return {
    volatility: r(stdev(daily) * ann),
    beta: r(beta(daily, panel.bench), 4),
    correlation: r(correlation(daily, panel.bench), 4),
    maxDrawdown: r(dd),
    trackingError: r(stdev(daily.map((x, i) => x - panel.bench[i])) * ann),
    cumulative: r(v - 1),
    daily,
  };
}

const KEYS = ['volatility', 'beta', 'correlation', 'maxDrawdown', 'trackingError', 'cumulative'];
/** { volatility: { from, to, change }, ... } between two replays. */
export function delta(a, b) {
  if (!a || !b) return null;
  return Object.fromEntries(
    KEYS.filter((k) => isNum(a[k]) && isNum(b[k])).map((k) => [
      k,
      { from: a[k], to: b[k], change: r(b[k] - a[k]) },
    ]),
  );
}

/** Concentration of a set of account weights, by instrument and sector. */
function shape(weights, sectorOf) {
  const w = Object.entries(weights).filter(([, x]) => x > 1e-9);
  const inv = w.reduce((s, [, x]) => s + x, 0) || 1;
  const by = new Map();
  for (const [t, x] of w)
    by.set(sectorOf[t] || 'Unclassified', (by.get(sectorOf[t] || 'Unclassified') || 0) + x / inv);
  const top = [...by]
    .filter(([s]) => s !== 'Unclassified' && s !== 'Funds')
    .sort((a, b) => b[1] - a[1])[0];
  return {
    effective: r(1 / w.reduce((s, [, x]) => s + (x / inv) ** 2, 0), 2),
    largest: r(Math.max(...w.map(([, x]) => x / inv))),
    topSector: top ? { sector: top[0], weight: r(top[1]) } : null,
  };
}

/** Lower is better for all of these once signed (a drawdown is negative, so it is flipped). */
const SCORE = {
  volatility: (d, b) => -d.volatility.change / b.volatility,
  beta: (d, b) => -d.beta.change / Math.max(0.1, Math.abs(b.beta)),
  correlation: (d) => -d.correlation.change * 2,
  drawdown: (d, b) => d.maxDrawdown.change / Math.max(0.01, Math.abs(b.maxDrawdown)),
  preservation: (d, b) =>
    d.maxDrawdown.change / Math.max(0.01, Math.abs(b.maxDrawdown)) -
    d.volatility.change / b.volatility,
};

/**
 * @param {object} input
 *   pool: universe entries; weights: today's ACCOUNT weights by ticker; keep: tickers never sold
 *   closes, volumes ({T: median dollar volume}|{}), benchmark, sectorOf
 *   inside: { T: share of the fund already held directly }
 *   goals: objective ids
 * @returns {{ status, stages: [{id,label,left,out:[{ticker,why}]}], rows, share, observations }}
 */
export function screenCandidates({
  pool,
  weights,
  keep = [],
  closes,
  volumes = {},
  benchmark,
  sectorOf = {},
  inside = {},
  goals = [],
  share = TEST_SHARE,
}) {
  const stages = [];
  let left = pool;
  const stage = (id, label, why) => {
    const out = [];
    left = left.filter((c) => {
      const w = why(c);
      if (w) out.push({ ticker: c.ticker, why: w });
      return !w;
    });
    stages.push({ id, label, left: left.length, out });
  };
  const held = Object.keys(weights).filter((t) => weights[t] > 1e-9);
  const base = returnsPanel({ tickers: held, closes, benchmark });
  if (!base || base.skipped.length || base.n < MIN_SCREEN_OBS)
    return { status: 'none', reason: 'too little shared price history', stages, rows: [] };

  stage('eligible', 'Eligible', (c) =>
    held.includes(c.ticker)
      ? 'already held'
      : ['leveraged', 'single'].includes(c.kind)
        ? 'leveraged'
        : null,
  );
  const days = new Set(base.dates);
  stage('data', 'Enough price history', (c) => {
    const n = (closes[c.ticker] || []).filter((x) => days.has(x.date)).length;
    return n >= base.dates.length * 0.97 ? null : n ? 'short history' : 'no prices';
  });
  stage('classified', 'Asset class known', (c) => (c.asset ? null : 'no classification'));
  stage('liquidity', 'Traded enough', (c) =>
    isNum(volumes[c.ticker]) && volumes[c.ticker] < MIN_DOLLAR_VOLUME ? 'thinly traded' : null,
  );
  stage('overlap', 'Not mostly owned already', (c) =>
    inside[c.ticker]?.inFund >= 0.5 ? 'over half already held directly' : null,
  );
  if (!left.length)
    return { status: 'none', reason: 'no candidate passed the screen', stages, rows: [] };

  const panel = returnsPanel({
    tickers: [...held, ...left.map((c) => c.ticker)],
    closes,
    benchmark,
  });
  if (!panel || panel.n < MIN_SCREEN_OBS)
    return { status: 'none', reason: 'too little shared price history', stages, rows: [] };
  left = left.filter((c) => panel.at.has(c.ticker));
  const before = replayStats(weights, panel);
  const free = held.filter((t) => !keep.includes(t));
  const sellable = free.reduce((s, t) => s + weights[t], 0);
  if (!before || sellable < share)
    return {
      status: 'none',
      reason: 'the positions you want to keep leave too little to move',
      stages,
      rows: [],
    };
  const wanted = goals.filter((g) => SCORE[g]);
  const rows = left.map((c) => {
    const w = { ...weights };
    for (const t of free) w[t] = weights[t] * (1 - share / sellable);
    w[c.ticker] = share;
    const after = replayStats(w, panel);
    const d = delta(before, after);
    const own = panel.at.get(c.ticker);
    const s = {
      ...sectorOf,
      [c.ticker]: c.sector || (c.role === 'stock' ? 'Unclassified' : 'Funds'),
    };
    const contribution = share * (covOf(own, after.daily) / varOf(after.daily));
    /* How much of its own movement neither the portfolio nor the benchmark explains. */
    const r2 = Math.max(correlation(own, before.daily) ** 2, correlation(own, panel.bench) ** 2);
    const parts = (wanted.length ? wanted : ['volatility', 'correlation']).map((g) =>
      SCORE[g](d, before),
    );
    const { daily, ...stats } = after;
    return {
      ticker: c.ticker,
      name: c.name,
      role: c.role,
      asset: c.asset,
      sector: c.sector || null,
      correlation: r(correlation(own, before.daily), 3),
      beta: r(beta(own, panel.bench), 3),
      volatility: r(stdev(own) * ann, 4),
      marginal: r(beta(own, before.daily), 3),
      independence: r(1 - r2, 3),
      dollarVolume: volumes[c.ticker] ?? null,
      overlap: inside[c.ticker] || null,
      impact: d,
      after: { ...stats, ...shape(w, s) },
      riskShare: r(contribution, 4),
      score: r(goals.includes('distinct') ? mean(parts) + (1 - r2) * 0.1 : mean(parts), 5),
      observations: panel.n,
    };
  });
  /* A candidate that raised volatility is not offered to a reader who asked for less risk,
     however low its correlation. */
  const risky = goals.some((g) => ['volatility', 'drawdown', 'beta', 'preservation'].includes(g));
  const out = [];
  const kept = rows.filter((x) => {
    const bad = risky && x.impact.volatility.change > 0 ? 'raised portfolio volatility' : null;
    if (bad) out.push({ ticker: x.ticker, why: bad });
    return !bad;
  });
  stages.push({ id: 'impact', label: 'Helps the goal you gave', left: kept.length, out });
  const { daily, ...now } = before;
  return {
    status: kept.length ? 'ok' : 'none',
    reason: kept.length ? null : 'none helped the goal over this window',
    share,
    from: panel.dates[1],
    to: panel.dates.at(-1),
    observations: panel.n,
    before: { ...now, ...shape(weights, sectorOf) },
    stages,
    rows: kept.sort((a, b) => b.score - a.score || a.ticker.localeCompare(b.ticker)),
  };
}
const varOf = (xs) => {
  const m = mean(xs);
  return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
};
const covOf = (xs, ys) => {
  const mx = mean(xs);
  const my = mean(ys);
  return xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / (xs.length - 1);
};
