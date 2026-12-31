/**
 * Home dashboard redesign (Nov 2026): the derived snapshot and formatters
 * in src/lib/dashboard/derive.js, and the wiring rules from the handoff
 * (one snapshot for every card, tokens only, no em dashes or emoji, no
 * horizontal scroll on recent transactions).
 *   node --no-warnings --test scripts/check-dashboard-redesign.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  assetClassOf,
  assetFilters,
  buildDashboardData,
  diversificationBadge,
  diversificationScore,
  fmtCompactMoney,
  fmtMoney,
  fmtQty,
  fmtSignedMoney,
  fmtSignedPct,
  largestRemainder,
  niceTicks,
  pickTickIndices,
  rangeChange,
  riskBadge,
  riskScore,
  seriesRows,
  txnType,
} from '../src/lib/dashboard/derive.js';

import {
  BENCHMARKS,
  comparisonRows,
  dayMove,
  dayRows,
  lastReading,
  ownHistory,
  periodCovering,
  rangesBeyond,
  rowsChange,
  startsLate,
} from '../src/lib/dashboard/performance.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const H = (ticker, value, sector, pnl = 0, extra = {}) => ({
  ticker,
  company: `${ticker} Inc.`,
  value,
  quantity: 10,
  price: value / 10,
  dayChangeAbs: 1,
  dayChangePct: 0.5,
  unrealizedPnl: pnl,
  unrealizedPnlPct: value ? (pnl / (value - pnl)) * 100 : 0,
  sector,
  ...extra,
});

test('money and deltas: 2 decimals, always signed', () => {
  assert.equal(fmtMoney(4919865.208), '$4,919,865.21');
  assert.equal(fmtMoney(-12), '-$12.00');
  assert.equal(fmtSignedMoney(338438.71), '+$338,438.71');
  assert.equal(fmtSignedMoney(-0.5), '-$0.50');
  assert.equal(fmtSignedMoney(0), '$0.00');
  assert.equal(fmtSignedPct(7.284), '+7.28%');
  assert.equal(fmtSignedPct(-4.74), '-4.74%');
  assert.equal(fmtSignedPct(null), 'N/A');
  assert.equal(fmtCompactMoney(4919865), '$4.92M');
  assert.equal(fmtCompactMoney(4200000), '$4.20M');
  assert.equal(fmtQty(5206.2), '5,206.2');
});

test('largest remainder always sums to 100', () => {
  assert.deepEqual(largestRemainder([75.6, 14.6, 9.8]), [75, 15, 10]);
  assert.deepEqual(largestRemainder([1, 1, 1]), [34, 33, 33]);
  for (let k = 0; k < 50; k += 1) {
    const v = Array.from({ length: 1 + (k % 7) }, (_, i) => ((i + 1) * 7919 * (k + 3)) % 1000);
    assert.equal(
      largestRemainder(v).reduce((a, b) => a + b, 0),
      100,
    );
  }
});

test('axis helpers: nice bounds, about 5 y ticks, 6 x ticks', () => {
  const t = niceTicks(4250000, 4920000, 5);
  assert.equal(t[0], 4200000);
  assert.equal(t.at(-1), 5000000);
  assert.ok(t.length >= 4 && t.length <= 7);
  assert.deepEqual(pickTickIndices(30, 6), [0, 6, 12, 17, 23, 29]);
  assert.deepEqual(pickTickIndices(3, 6), [0, 1, 2]);
});

test('scores and badges', () => {
  assert.equal(riskScore([], 1000), 0);
  assert.equal(riskScore([H('A', 1000, 'Tech')], 0), 10);
  assert.equal(diversificationScore([H('A', 1000, 'Tech')]), 0);
  const spread = ['Tech', 'Health', 'Energy', 'Finance', 'Utilities'].flatMap((sec, i) => [
    H(`A${i}`, 100, sec),
    H(`B${i}`, 100, sec),
  ]);
  assert.equal(diversificationScore(spread), 100);
  assert.deepEqual(riskBadge(3.9).label, 'Low');
  assert.deepEqual(riskBadge(6.2), { label: 'Moderate', tone: 'warn' });
  assert.deepEqual(riskBadge(7).label, 'High');
  assert.deepEqual(diversificationBadge(83), { label: 'Well diversified', tone: 'up' });
  assert.equal(diversificationBadge(60).label, 'Moderate');
  assert.equal(diversificationBadge(40).label, 'Concentrated');
});

test('snapshot integrity (handoff section 4)', () => {
  const holdings = [
    H('ORCL', 1291493.13, 'Technology', 291493),
    H('GLW', 435384.82, 'Technology', 78179),
    H('TSLA', 552737.91, 'Consumer Cyclical', 52738, { price: 415.88, dayChangePct: 1.2 }),
    H('LLY', 247588.1, 'Healthcare', -12000),
  ];
  const d = buildDashboardData({
    holdings,
    cash: 383152.76,
    startingValue: 2500000,
    watchlist: [{ ticker: 'TSLA', company: 'Tesla', price: 378.05, dayChangePct: 5.54 }],
    transactions: [
      { id: 1, ticker: 'MU', side: 'sell', total: 10, ts: '2026-05-01T00:00:00Z' },
      { id: 2, ticker: 'ORCL', side: 'buy', total: 20, ts: '2026-06-01T00:00:00Z' },
    ],
  });
  const sum = holdings.reduce((s, h) => s + h.value, 0) + 383152.76;
  assert.ok(Math.abs(d.totals.currentValue - sum) < 0.005, 'value = holdings + cash');
  assert.equal(d.watchlist[0].price, 415.88, 'one price per ticker');
  assert.equal(d.watchlist[0].dayChangePct, 1.2);
  assert.equal(
    d.sectors.reduce((s, x) => s + x.pct, 0),
    100,
    'sectors sum to 100',
  );
  assert.ok(d.sectors.some((x) => x.isCash));
  assert.equal(d.holdings[0].ticker, 'ORCL', 'sorted by value');
  assert.equal(d.bestPerformer.ticker, 'ORCL');
  // Weights come from holdings; footer P&L belongs to its own ticker.
  for (const w of d.profits.topWeights) {
    const h = d.holdings.find((x) => x.ticker === w.ticker);
    assert.equal(w.pnl, h.unrealizedPnl);
    assert.ok(Math.abs(w.weightPct - (h.value / d.totals.currentValue) * 100) < 1e-9);
  }
  // Bars plus realized reconcile with total P&L; losses are listed.
  const unreal = holdings.reduce((s, h) => s + h.unrealizedPnl, 0);
  assert.ok(Math.abs(unreal + d.profits.realized - d.totals.totalPnl) < 0.005);
  assert.ok(d.profits.rows.some((r) => r.pnl < 0));
  assert.equal(d.transactions[0].ticker, 'ORCL', 'newest first');
  assert.equal(d.transactions[1].amount, -10, 'sells are negative');
});

test('series rows pin the last point to the live value', () => {
  const pts = [
    { at: '2026-10-11T00:00:00Z', value: 100 },
    { at: '2026-11-09T00:00:00Z', value: 110 },
  ];
  const rows = seriesRows(pts, 120);
  assert.equal(rows.at(-1).value, 120);
  assert.deepEqual(rangeChange(rows), { abs: 20, pct: 20 });
});

test('a holding with no live price: no return, and realized still adds up', () => {
  const d = buildDashboardData({
    holdings: [
      H('A', 1200, 'Technology', 200, { avgCost: 100 }),
      { ...H('B', 500, 'Healthcare', null, { avgCost: 50 }), unrealizedPnlPct: null },
    ],
    cash: 400,
    startingValue: 1950,
  });
  assert.equal(d.holdings.find((h) => h.ticker === 'B').unrealizedPnl, null);
  assert.deepEqual(
    d.profits.rows.map((r) => r.ticker),
    ['A'],
    'no bar for a return we do not have',
  );
  assert.ok(Math.abs(d.profits.realized - -50) < 1e-9);
});

test('asset filters show only what is held; types come from the record', () => {
  assert.equal(assetClassOf({ type: 'Stock' }), 'Stocks');
  assert.equal(assetClassOf({ type: 'Stock', sector: 'ETF' }), 'ETFs');
  assert.equal(assetClassOf({ type: 'derivative' }), 'Options');
  assert.deepEqual(assetFilters([{ assetClass: 'Stocks' }]), ['All', 'Stocks']);
  assert.equal(txnType('buy').label, 'Buy');
  assert.equal(txnType('withdrawal').label, 'Withdrawal');
  assert.equal(txnType(undefined).label, 'N/A');
  const d = buildDashboardData({
    holdings: [],
    cash: 1,
    transactions: [{ id: 1, ticker: 'X', side: 'sell', total: 5, ts: '2026-06-01T12:00:00Z' }],
  });
  assert.equal(d.transactions[0].type.label, 'Sell');
});

test("performance: only the member's own history is drawn as theirs", () => {
  const points = [{ at: '2026-12-01T16:00:00Z', value: 100 }];
  assert.deepEqual(ownHistory({ source: 'synthetic', points }), [], 'sample curve refused');
  assert.deepEqual(ownHistory({ source: 'trade-replay', reconciled: false, points }), []);
  assert.equal(ownHistory({ source: 'trade-replay', reconciled: true, points }).length, 1);
  assert.equal(ownHistory({ source: 'snaptrade_snapshots', points }).length, 1);
});

test('performance: every line starts at 0% on the same session and ends live', () => {
  const now = Date.parse('2026-12-04T20:00:00Z');
  const days = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  const indexSeries = {
    spx: days.map((ymd, i) => ({ ymd, close: 100 + i })),
    gold: days.slice(0, 4).map((ymd, i) => ({ ymd, close: 50 - i })),
  };
  const points = days.slice(1).map((d, i) => ({ at: `${d}T16:00:00Z`, value: 1000 + i * 10 }));
  const rows = comparisonRows({ points, currentValue: 1100, indexSeries, now });
  assert.equal(rows[0].at.slice(0, 10), '2026-12-01', 'starts where the portfolio does');
  for (const k of ['portfolio', 'spx', 'gold']) assert.equal(rows[0][k], 0, k);
  assert.ok(Math.abs(lastReading(rows, 'portfolio') - 10) < 1e-9);
  assert.deepEqual(rowsChange(rows).abs, 100);
  assert.ok(Math.abs(rowsChange(rows).pct - 10) < 1e-9, 'overview and chart agree');
  assert.equal(rows.at(-1).gold, rows.at(-2).gold, 'a missing session carries the last close');

  const custom = { start: new Date(2026, 11, 1), end: new Date(2026, 11, 3) };
  const cut = comparisonRows({ points, currentValue: 9999, custom, indexSeries, now });
  assert.equal(cut.at(-1).at.slice(0, 10), '2026-12-03');
  assert.equal(cut.at(-1).value, 1020, 'a past window keeps its own last value');

  const alone = comparisonRows({ points: [], currentValue: 5, indexSeries, now });
  assert.equal(lastReading(alone, 'portfolio'), null);
  assert.ok(lastReading(alone, 'spx') > 0);
});

test('performance: 1D is the prior close against now, and needs every quote', () => {
  const hs = [{ dayChangeAbs: 10 }, { dayChangeAbs: -5 }];
  assert.deepEqual(dayMove(hs, 105), { abs: 5, pct: 5 });
  assert.equal(dayMove([...hs, { dayChangeAbs: null }], 105), null);
  const rows = dayRows({ abs: 5, pct: 5 }, { spx: 0.4 });
  assert.equal(rows.length, 2);
  assert.equal(rows[1].portfolio, 5);
  assert.equal(rows[1].spx, 0.4);
  assert.equal(rows[1].gold, undefined);
  assert.deepEqual(dayRows(null, {}), []);
});

test('performance: ranges and the benchmark window', () => {
  const now = Date.parse('2026-12-27T12:00:00Z');
  assert.equal(periodCovering('2026-12-10', now), '1M');
  assert.equal(periodCovering('2026-04-28', now), '1Y');
  assert.equal(periodCovering(null, now), 'ALL');
  assert.equal(startsLate('1Y', '2026-04-28', now), true);
  assert.equal(startsLate('1M', '2026-04-28', now), false);
  assert.deepEqual(rangesBeyond('2026-04-28', now), ['3Y', '5Y', '10Y']);
  assert.deepEqual(rangesBeyond(null, now), []);
  const api = read('src/app/api/market/index-history/route.js');
  for (const b of BENCHMARKS) assert.match(api, new RegExp(`\\b${b.key}: \\{`), b.label);
});

test('wiring: one snapshot, shared pieces, copy rules', () => {
  const page = read('src/components/dashboard/home/DashboardPage.jsx');
  const snapshot = read('src/hooks/usePortfolioSnapshot.js');
  assert.match(snapshot, /buildDashboardData\(/);
  assert.match(page, /className="ez-canvas"/);
  const hooks = 'useMockPortfolio usePlaidPortfolioSummary usePerformanceComparison'.split(' ');
  for (const hook of hooks)
    assert.match(page + snapshot, new RegExp(hook), `${hook} feeds the page`);
  assert.match(
    page,
    /s\.board[\s\S]*<MetricRow[\s\S]*<OverviewCard[\s\S]*<PerformanceCard[\s\S]*<SectorCard[\s\S]*<TransactionsCard[\s\S]*<HoldingsCard/,
    "the owner's order of December 30, 2026: overview above the chart, sectors under it",
  );
  const sections = read('src/components/dashboard/home/sections.jsx');
  /* The owner removed the Total profits card on December 31, 2026. */
  assert.doesNotMatch(page + sections, /ProfitsCard|Total profits/);
  const board = read('src/app/(dashboard)/home-dashboard/dashboard.module.css');
  assert.match(board, /\.board \{[^}]*align-items: stretch;/, 'both columns end on one line');
  assert.match(board, /\.pair \{[^}]*flex: 1;[^}]*align-items: stretch;/);
  assert.match(sections, /rows\.length >= FILL_ROWS && s\.fill/, 'tables fill their card');
  assert.doesNotMatch(sections, /<svg|ridge/i, 'no decorative header graphic');
  assert.match(sections, /home\/PortfolioComparisonChart/, "the Home page's own chart");
  assert.match(sections, /variant="finance"/, 'the shared money table');
  assert.match(
    sections,
    /<ActionButton[^>]*variant="primary"[\s\S]*Trade[\s\S]*Deposit funds[\s\S]*Rebalance[\s\S]*View full portfolio/,
    'the actions share one line with View full portfolio',
  );
  assert.equal(sections.match(/<SummaryMetrics\b/g)?.length, 2, 'the shared figure row');
  assert.match(sections, /endTag=\{false\}/, "the lines end on the card's right edge");
  assert.doesNotMatch(
    read('src/components/home/PortfolioComparisonChart.jsx'),
    /Drag across the chart/,
  );
  for (const col of ['Ticker', 'Company', 'Shares', 'Avg. cost', 'Price', 'Market value', 'Action'])
    assert.ok(sections.includes(col), `${col} column`);
  const css = read('src/app/(dashboard)/home-dashboard/dashboard.module.css').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i, 'no raw colours');
  const kit = read('src/components/dashboard/kit/kit.module.css');
  assert.doesNotMatch(kit.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,8}\b|rgba?\(/i);
  assert.match(kit, /prefers-reduced-motion: reduce/);
  const ds = read('src/components/ds/ds.css');
  assert.match(ds, /ds-table--finance tbody td \{[^}]*height: 52px/);
  for (const f of ['home/DashboardPage', 'home/sections', 'kit/index']) {
    const src = read(`src/components/dashboard/${f}.jsx`);
    assert.ok(!src.includes('—'), `${f}: no em dash`);
    assert.doesNotMatch(src, /[\u{1F300}-\u{1FAFF}ⓘ▾↗→‹›]/u, `${f}: no emoji or glyph icons`);
    assert.doesNotMatch(src, /lucide-react/);
    assert.doesNotMatch(src, /#[0-9a-fA-F]{6}\b/, `${f}: no hex`);
  }
});
