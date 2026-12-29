/**
 * US Equities Portfolio workspace (Dec 6 2026).
 *   node --no-warnings --test scripts/check-portfolio-research.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../src/lib/portfolio-research/model.js';
import * as MC from '../src/lib/portfolio-research/monte-carlo.js';
import * as IM from '../src/lib/portfolio-research/illustrative-models.js';

const read = (p) => fs.readFileSync(p, 'utf8');
const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('connected holdings: values, merged lots, unpriced dropped, no guessed sector', () => {
  const p = M.positionsFromConnected({
    holdings: [
      {
        ticker_symbol: 'aapl',
        quantity: 2,
        price_per_share: 100,
        total_value: 200,
        cost_basis: 150,
        synced_at: '2026-12-05',
      },
      {
        ticker_symbol: 'AAPL',
        quantity: 1,
        price_per_share: 100,
        total_value: 100,
        cost_basis: 90,
        synced_at: '2026-12-04',
      },
      { ticker_symbol: 'ZZZ', quantity: 5, price_per_share: null, total_value: null },
      { ticker_symbol: 'MSFT', quantity: 1, price_per_share: 400, total_value: 400 },
    ],
  });
  assert.equal(p.length, 2);
  assert.deepEqual(
    p.map((x) => x.ticker),
    ['MSFT', 'AAPL'],
  );
  assert.equal(p[1].value, 300);
  assert.equal(p[1].cost, 240);
  assert.equal(p[1].asOf, '2026-12-04', 'oldest price date kept');
  assert.equal(p[0].sector, null);
  assert.equal(p[0].cost, null);
});

test('mock holdings: last recorded price, qty > 0 only', () => {
  const p = M.positionsFromMock(
    {
      positions: {
        NVDA: { qty: 10, currentPrice: 200, avgCost: 150 },
        X: { qty: 0, currentPrice: 1 },
        Y: { qty: 2 },
      },
    },
    '2026-12-01T00:00:00Z',
  );
  assert.equal(p.length, 1);
  assert.equal(p[0].value, 2000);
  assert.equal(p[0].cost, 1500);
  assert.equal(p[0].asOf, '2026-12-01T00:00:00Z');
  assert.deepEqual(M.positionsFromMock(null), []);
});

test('sectors: reference only, aliases to GICS names, Unclassified kept apart', () => {
  const p = M.withSectors(
    [
      { ticker: 'A', value: 60 },
      { ticker: 'B', value: 30 },
      { ticker: 'C', value: 10 },
    ],
    { A: 'Information Technology', B: 'Healthcare' },
  );
  assert.deepEqual(
    p.map((x) => x.sector),
    ['Information Technology', 'Health Care', null],
  );
  const a = M.allocation(p, 'sector');
  assert.deepEqual(
    a.rows.map((r) => r.key),
    ['Information Technology', 'Health Care', 'Unclassified'],
  );
  close(
    a.rows.reduce((s, r) => s + r.weight, 0),
    1,
  );
  close(a.unclassifiedWeight, 0.1);
  assert.equal(M.stressSector('Information Technology'), 'Technology');
  const h = M.allocation(p, 'holding');
  assert.equal(h.rows.length, 3);
  close(
    h.rows.reduce((s, r) => s + r.weight, 0),
    1,
  );
});

test('snapshot: gain on cost only where cost exists; concentration from weights', () => {
  const s = M.snapshot(
    [
      { ticker: 'A', value: 50, cost: 40 },
      { ticker: 'B', value: 30, cost: null },
      { ticker: 'C', value: 20, cost: 25 },
    ],
    100,
  );
  assert.equal(s.total, 200);
  assert.equal(s.invested, 100);
  assert.equal(s.gainOnCost, 5);
  close(s.gainOnCostPct, 5 / 65);
  close(s.costCoverage, 2 / 3);
  assert.equal(s.largest.ticker, 'A');
  close(s.largest.weight, 0.5);
  close(s.effectiveHoldings, 1 / (0.25 + 0.09 + 0.04));
  assert.equal(M.snapshot([], 0).gainOnCost, null);
});

test('series: synthetic or empty history is never charted', () => {
  assert.equal(M.isRealSeries({ source: 'synthetic', points: [{}, {}] }), false);
  assert.equal(M.isRealSeries({ source: 'empty', points: [] }), false);
  assert.equal(M.isRealSeries({ source: 'no-trades', points: [{}, {}] }), false);
  assert.equal(
    M.isRealSeries({ source: 'snaptrade_snapshots', points: [{ at: 'a', value: 1 }] }),
    false,
  );
  assert.equal(M.isRealSeries({ source: 'snaptrade_snapshots', points: [{}, {}] }), true);
  assert.equal(M.isRealSeries({ source: 'trade-replay', points: [{}, {}] }), true);
});

test('benchmark comparison: % from first shared day, shared days only, never dollars vs index', () => {
  const port = M.cleanSeries([
    { at: '2026-01-02T16:00:00Z', value: 100 },
    { at: '2026-01-03T16:00:00Z', value: 110 },
    { at: '2026-01-04T16:00:00Z', value: 121 },
    { at: '2026-01-05T16:00:00Z', value: 0 },
  ]);
  assert.equal(port.length, 3, 'non-positive values dropped');
  const bench = [
    { day: '2026-01-03', value: 5000 },
    { day: '2026-01-04', value: 5500 },
  ];
  const c = M.compareSeries(port, bench, 'ALL');
  assert.equal(c.from, '2026-01-03');
  assert.equal(c.rows.length, 2);
  close(c.portfolioPct, 0.1);
  close(c.benchmarkPct, 0.1);
  const alone = M.compareSeries(port, [], 'ALL');
  assert.equal(alone.benchmarkPct, null);
  close(alone.portfolioPct, 0.21);
});

test('periods: only ranges the history covers', () => {
  const s = [
    { day: '2026-06-01', value: 1 },
    { day: '2026-12-01', value: 2 },
  ];
  assert.deepEqual(
    M.availablePeriods(s),
    ['1M', '3M', '6M', 'ALL'],
    'no YTD or 1Y before the history starts',
  );
  assert.deepEqual(M.availablePeriods([{ day: '2026-01-01', value: 1 }]), []);
  assert.equal(M.periodStart('2026-12-01', 'YTD'), '2026-01-01');
  assert.equal(M.periodStart('2026-12-01', '3M'), '2026-09-01');
});

test('observations are deterministic, cite their basis, and never predict returns', () => {
  const pos = M.withSectors(
    [
      { ticker: 'NVDA', value: 40 },
      { ticker: 'AVGO', value: 30 },
      { ticker: 'JNJ', value: 20 },
      { ticker: 'Q', value: 10 },
    ],
    { NVDA: 'Information Technology', AVGO: 'Information Technology', JNJ: 'Health Care' },
  );
  const snap = M.snapshot(pos);
  const alloc = M.allocation(pos);
  const risk = {
    empty: false,
    from: '2025-12-01',
    to: '2026-12-01',
    averageCorrelation: 0.7,
    effectiveHoldings: 3.2,
    holdings: [
      { ticker: 'NVDA', weight: 0.4, riskShare: 0.6 },
      { ticker: 'JNJ', weight: 0.2, riskShare: 0.05 },
    ],
  };
  const a = M.observations({ snap, alloc, risk });
  assert.deepEqual(a, M.observations({ snap, alloc, risk }));
  assert.ok(a.length <= 4);
  for (const o of a) {
    assert.ok(o.basis);
    assert.doesNotMatch(`${o.title} ${o.text}`, /will (rise|fall|outperform)|expected to/i);
  }
  assert.equal(a[0].id, 'largest');
  assert.ok(a.some((o) => o.id === 'sector'));
});

test('Monte Carlo: seeded, true median, ordered percentiles, goal probability', () => {
  const args = {
    start: 50000,
    monthly: 1000,
    years: 10,
    mean: 0.07,
    vol: 0.18,
    goal: 200000,
    runs: 1000,
  };
  const a = MC.simulate(args);
  const b = MC.simulate(args);
  assert.equal(a.median, b.median, 'same seed, same result');
  assert.ok(a.p10 <= a.median && a.median <= a.p90);
  assert.ok(a.probability >= 0 && a.probability <= 1);
  assert.equal(a.bands.length, 11);
  assert.equal(a.bands[0].p50, 50000);
  for (const band of a.bands) assert.ok(band.p10 <= band.p50 && band.p50 <= band.p90);
  assert.equal(
    a.histogram.reduce((s, h) => s + h.count, 0),
    1000,
  );
  assert.equal(a.contributed, 50000 + 1000 * 120);
  const flat = MC.simulate({ ...args, vol: 0, mean: 0, monthly: 0 });
  assert.equal(flat.median, 50000);
  assert.equal(flat.probability, 0);
  assert.equal(MC.simulate({ ...args, runs: 5 }).runs, 100, 'runs clamped');
  assert.equal(MC.quantile([1, 2, 3, 4], 0.5), 2.5, 'median, not mean');
});

test('illustrative models keep their behaviour and are labelled as such', () => {
  assert.deepEqual(IM.riskTemplate(0), IM.RISK_TEMPLATES.defensive);
  assert.deepEqual(IM.riskTemplate(100), IM.RISK_TEMPLATES.aggressive);
  for (const r of [0, 33, 55, 100])
    assert.equal(
      Object.values(IM.riskTemplate(r)).reduce((a, b) => a + b, 0),
      100,
    );
  const t = IM.viewTilt(IM.VIEW_BASELINE, 'US Large', 'EM', 100);
  assert.equal(t['US Large'], 50);
  assert.equal(t.EM, 2);
  assert.equal(
    Object.values(t).reduce((a, b) => a + b, 0),
    100,
  );
  assert.deepEqual(IM.viewTilt(IM.VIEW_BASELINE, 'US Large', 'EM', 0), IM.VIEW_BASELINE);
  const mix = IM.currentMix(
    [
      { value: 80, type: 'equity' },
      { value: 20, type: 'etf' },
    ],
    0,
    'mpt',
  );
  assert.equal(mix.Stocks, 80);
  assert.equal(mix['Not mapped'], 20);
  const ui = read('src/components/research/portfolio/ModelSections.jsx');
  assert.match(ui, /Illustrative models, not optimizers/);
  assert.match(ui, /not a calibrated\s+risk forecast/);
  assert.match(ui, /Outcomes are not\s+forecasts or\s+guarantees/);
  assert.doesNotMatch(
    ui,
    /efficient frontier solution|optimal (mix|allocation)|posterior allocation/i,
  );
  assert.doesNotMatch(ui, /alert\(|Apply hedge/, 'no trade or hedge execution');
});

test('workspace: sources never combined, sample labelled, honest unsupported states', () => {
  const w = read('src/components/research/portfolio/PortfolioWorkspace.jsx');
  const h = read('src/components/research/portfolio/usePortfolioResearch.js');
  assert.match(w, /Sample portfolio\.<\/strong>/);
  assert.match(w, /a curve is not reconstructed from today&apos;s holdings/);
  assert.match(w, /account value includes deposits and withdrawals/);
  assert.match(w, /<EmptyChoice/);
  assert.doesNotMatch(h, /SAMPLE_POSITIONS[^;]*\|\|/, 'no silent sample fallback');
  assert.match(h, /if \(source === 'sample'\) return \{ positions: SAMPLE_POSITIONS/);
  assert.match(
    h,
    /status === 402 \|\| r\.status === 403\)\s*return setRisk\(\{ status: 'gated'/,
    'plan gate respected',
  );
  assert.match(h, /isRealSeries\(r\.body\)/);
  // A failed benchmark leaves the portfolio line.
  assert.match(w, /the portfolio is shown alone/);
});

test('risk route keeps its plan gate and own-user scoping; sectors route is reference only', () => {
  const r = read('src/app/api/quants/portfolio-risk/route.js');
  assert.match(r, /requireFeature\(user, 'quant-lab'\)/);
  assert.match(r, /\.from\('plaid_holdings'\)[\s\S]*?\.eq\('user_id', user\.id\)/);
  assert.match(r, /sectorOf, source/);
  const s = read('src/app/api/portfolio/sectors/route.js');
  assert.match(s, /requireAuth: true/);
  assert.match(s, /\.from\('ticker_sectors'\)/);
  assert.match(s, /slice\(0, 100\)/);
});

test('portfolio view mounts the workspace; Company view untouched', () => {
  const v = read('src/components/research/market/MarketPortfolioView.jsx');
  assert.match(
    v,
    /<PortfolioWorkspace\s+filters=\{filters\}\s+onOpenCompany=\{onOpenCompany\}\s+onSelection=\{onPortfolioSelection\}\s+query=\{holdingQuery\}\s+onQuery=\{onHoldingQuery\}\s+onHoldings=\{onHoldings\}\s+\/>/,
  );
  assert.doesNotMatch(v, /StressTestCard|MPTCard|BlackLittermanCard|MonteCarloCard/);
  assert.ok(fs.existsSync('src/hooks/useStressPortfolio.js'), 'Company view extras still use it');
});
