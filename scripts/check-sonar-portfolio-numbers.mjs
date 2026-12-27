/**
 * The portfolio engine's figures against values computed without it (Dec 27 2026).
 *
 * scripts/sonar-portfolio/independent.py makes synthetic prices and computes each expectation
 * with numpy and scipy from textbook definitions; independent.json holds both. A difference
 * means one of the two is wrong, so an expectation here is never edited to match the engine.
 *
 *   npm run test:sonar-portfolio-numbers
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const F = JSON.parse(
  readFileSync(new URL('./sonar-portfolio/independent.json', import.meta.url), 'utf8'),
);
const E = F.expected;
const lib = (f) => import(`../src/lib/sonar/portfolio/${f}.js`);
const { benchmarkStudy, riskStudy } = await lib('analytics');
const { replayStats, returnsPanel, screenCandidates } = await lib('impact');
const { rebalance, shock } = await lib('rebalance');
const { macroSensitivity } = await lib('regress');
const { fundMatrix, lookThrough } = await lib('lookthrough');
const { optimizeHoldings } = await lib('optimize');
const { incomeStudy } = await lib('income');
const { liquidityStudy } = await lib('liquidity');

const bars = (p) => p.map((close, i) => ({ date: F.days[i], close }));
const closes = Object.fromEntries(Object.entries(F.prices).map(([t, p]) => [t, bars(p)]));
const bench = bars(F.benchmark);
const held = Object.keys(F.quantity);
const near = (a, b, tol, what) =>
  assert.ok(Math.abs(a - b) <= tol, `${what}: engine ${a}, independent ${b}`);
const same = (got, want, tol, what) => {
  for (const k of Object.keys(want)) near(got[k], want[k], tol, `${what}.${k}`);
};
const panel = () => returnsPanel({ tickers: held, closes, benchmark: bench });

test('replay at today’s weights: volatility, beta, correlation, drawdown, tracking error, return', () => {
  same(replayStats(E.weights, panel()), E.replay, 2e-4, 'replay');
});

test('holdings risk: shares of risk, pair correlation, volatility', () => {
  const r = riskStudy({
    holdings: held.map((ticker) => ({ ticker, quantity: F.quantity[ticker] })),
    cash: F.cash,
    series: closes,
    benchmark: bench,
  });
  same(
    Object.fromEntries(r.holdings.map((h) => [h.ticker, h.riskShare])),
    E.riskShare,
    2e-4,
    'riskShare',
  );
  const i = r.matrix.tickers.indexOf('AA');
  const j = r.matrix.tickers.indexOf('BB');
  near(r.matrix.corr[i][j], E.pairAA_BB, 1e-3, 'correlation AA, BB');
  near(r.volatility, E.replay.volatility, 2e-4, 'volatility');
  near(r.beta, E.replay.beta, 2e-3, 'beta');
});

test('account history against the benchmark', () => {
  const s = benchmarkStudy(
    F.account.map((value, i) => ({ day: F.accountDays[i], value })),
    bench,
    'ALL',
    F.bill.map((value, i) => ({ date: F.days[i], value })),
  );
  same(s, E.study, 2e-4, 'study');
  near(s.adjusted.sharpe, E.sharpe, 0.006, 'Sharpe ratio');
  near(s.adjusted.alpha.value, E.alpha.value, 5e-3, 'alpha');
  near(s.adjusted.alpha.se, E.alpha.se, 5e-3, 'error of alpha');
});

const book = () => ({
  holdings: held.map((ticker) => ({
    ticker,
    sector: F.sector[ticker],
    weight: E.investedWeights[ticker],
  })),
  cash: F.cash / held.reduce((s, t) => s + F.quantity[t] * F.prices[t].at(-1), 0),
});

test('rebalancing: three denominators, cash, and a sector limit measured after a position cut', () => {
  const r = rebalance(book(), { targets: { AA: 0.2 } });
  const a = r.rows.find((x) => x.ticker === 'AA');
  near(r.turnover, E.rebalance.turnover, 1e-5, 'turnover');
  near(a.account.proposed, E.rebalance.aaAccount, 1e-5, 'share of the account');
  near(a.after, E.rebalance.aaAfter, 1e-5, 'share of what stays invested');
  near(r.cash.account.proposed, E.rebalance.cashAccount, 1e-5, 'cash');
  const total = r.rows.reduce((s, x) => s + x.account.proposed, 0) + r.cash.account.proposed;
  near(total, 1, 1e-5, 'account total');
  const c = rebalance(book(), {
    targets: {},
    maxPosition: null,
    sectorCaps: { 'Information Technology': 0.45 },
  });
  assert.ok(c.ok);
  const both = rebalance(
    { ...book(), holdings: book().holdings.map((h) => (h.ticker === 'AA' ? { ...h } : h)) },
    { maxPosition: 0.2, sectorCaps: { 'Information Technology': 0.45 } },
  );
  if (E.investedWeights.BB <= 0.2)
    for (const t of ['AA', 'BB'])
      near(
        both.rows.find((x) => x.ticker === t).proposed,
        E.sectorCap[t],
        1e-5,
        `sector limit ${t}`,
      );
});

test('shocks: a sector fall, and a market fall through each holding’s beta', () => {
  const b = book();
  near(
    shock({ ...b, kind: 'sector', sector: 'Information Technology', size: 0.25 }).loss,
    E.sectorShock,
    1e-4,
    'sector',
  );
  const r = riskStudy({
    holdings: held.map((ticker) => ({ ticker, quantity: F.quantity[ticker] })),
    cash: F.cash,
    series: closes,
    benchmark: bench,
  });
  const betas = Object.fromEntries(r.holdings.map((h) => [h.ticker, h.beta]));
  near(shock({ ...b, kind: 'market', size: 0.2, betas }).loss, E.marketShock, 1e-3, 'market');
});

test('an addition at a tenth of the account', () => {
  const s = screenCandidates({
    pool: [{ ticker: 'FF', name: 'FF', role: 'bonds', asset: 'Fixed income' }],
    weights: E.weights,
    closes,
    benchmark: bench,
  });
  const x = s.rows[0];
  for (const k of [
    'volatility',
    'beta',
    'correlation',
    'maxDrawdown',
    'trackingError',
    'cumulative',
  ])
    near(x.impact[k].to, E.withFF[k], 2e-4, `with FF ${k}`);
  near(x.independence, E.independenceFF, 1e-3, 'independence');
});

test('fund overlap is the smaller weight in each shared company', () => {
  const rows = (f) => ({
    reportDate: '2026-09-30',
    rows: Object.entries(f).map(([ticker, pct]) => ({ ticker, pct, asset: 'EC', country: 'US' })),
  });
  const funds = { F1: rows(F.fund1), F2: rows(F.fund2) };
  const m = fundMatrix([{ ticker: 'F1' }, { ticker: 'F2' }], funds);
  near(m.share[0][1], E.overlap, 1e-9, 'overlap');
  /* 60% in F1 and 40% held in AA directly: 40% + 60% of 6%. */
  const l = lookThrough({
    positions: [
      { ticker: 'F1', name: 'F1 ETF', type: 'etf', value: 60 },
      { ticker: 'AA', type: 'stock', value: 40 },
    ],
    funds,
  });
  near(l.companies.find((c) => c.ticker === 'AA').weight, 0.436, 1e-9, 'look-through');
});

test('sensitivity beside the market, on first differences', () => {
  const p = panel();
  const t = replayStats(E.weights, p);
  const m = macroSensitivity({
    dates: p.dates,
    returns: t.daily,
    bench: p.bench,
    series: { DGS10: F.rate.map((value, i) => ({ date: F.days[i], value })) },
  }).rows[0];
  near(m.effect, E.macro.effect, 2e-5, 'effect');
  near(m.error, E.macro.error, 2e-5, 'error');
  near(m.t, E.macro.t, 0.02, 't');
});

test('optimizer reaches the same weights as an independent solver', () => {
  const o = optimizeHoldings({ panel: panel(), weights: E.weights, maxPosition: 0.35 });
  near(o.shrinkage, E.shrinkage, 1e-3, 'shrinkage');
  const got = (id) =>
    Object.fromEntries(o.rows.find((r) => r.id === id).weights.map((w) => [w.ticker, w.weight]));
  same(got('min_variance'), E.minVariance, 0.004, 'lowest variance');
  same(got('risk_parity'), E.riskParity, 0.01, 'equal risk');
  same(got('max_diversification'), E.maxDiversification, 0.01, 'most diversified');
  for (const r of o.rows) {
    near(
      r.weights.reduce((s, w) => s + w.weight, 0),
      1,
      1e-3,
      `${r.id} total`,
    );
    assert.ok(
      r.weights.every((w) => w.weight >= -1e-6 && w.weight <= 0.35 + 1e-3),
      r.id,
    );
  }
});

test('income: twelve months of regular dividends, specials apart', () => {
  const days = ['2026-02-10', '2026-05-12', '2026-08-11', '2026-11-10'];
  const i = incomeStudy({
    positions: [
      { ticker: 'AA', quantity: 300, price: F.prices.AA.at(-1), value: 300 * F.prices.AA.at(-1) },
    ],
    dividends: {
      AA: [
        ...days.map((exDate) => ({ exDate, amount: 0.5, special: false })),
        { exDate: '2026-06-01', amount: 3, special: true },
      ],
    },
    asOf: F.days.at(-1),
  });
  near(i.annual, E.income.annual, 1e-9, 'income');
  near(i.yield, E.income.yieldAA, 1e-5, 'yield');
  near(i.special, 900, 1e-9, 'special');
});

test('liquidity: shares over a tenth of average volume', () => {
  const l = liquidityStudy({
    positions: [{ ticker: 'AA', quantity: 300, value: 1 }],
    bars: { AA: closes.AA.map((b) => ({ ...b, volume: 1000 })) },
    consolidated: { AA: true },
  });
  near(l.longest.days, E.liquidity.days, 1e-9, 'days');
});
