/**
 * Sonar benchmark-to-production validation (Nov 30 2026): the routing decisions for the five
 * benchmark families, and the low-risk fixes the validation made (screen conditions are not
 * assumption changes, a chart question is technical, co-movement is its own family and not a
 * screen, the methodology card names a country ranking only for one, a measure-led KPI strip).
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-benchmark-validation.mjs
 *
 * Deterministic: no network, no model call.
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { trace, BENCHMARKS } = await import('./sonar-benchmark-trace.mjs');
const { planModelling } = await import('../src/lib/sonar/finmodel/plan.js');
const RB = await import('../src/lib/sonar/research-board.js');

const T = Object.fromEntries(BENCHMARKS.map((b) => [b.id, trace(b.query)]));

test('01 screening: computed screen, Composer attached, no model recalculation', () => {
  assert.equal(T['01'].canonicalFamily, 'multi_stage_screen');
  assert.equal(T['01'].computed, true);
  assert.deepEqual(T['01'].composerAttach, ['financial-screen:supported']);
  assert.equal(T['01'].macroAdmissible, false);
  assert.equal(T['01'].dashboardTheme, 'screen');
  assert.ok(!planModelling(BENCHMARKS[0].query).ops.includes('recalculate_dcf'));
  /* A real assumption follow-up still recalculates. */
  assert.ok(planModelling('Change WACC to 10%').ops.includes('recalculate_dcf'));
});

test('02 correlation: its own family and theme, never a screen hand-off', () => {
  for (const id of ['02', '02b']) {
    assert.deepEqual(T[id].families, ['correlation'], id);
    assert.equal(T[id].computed, false, id);
    assert.equal(T[id].dashboardTheme, 'correlation', id);
  }
});

test('03 valuation: valuation family, DCF operations planned, valuation theme', () => {
  for (const id of ['03', '03b']) {
    assert.deepEqual(T[id].families, ['valuation'], id);
    assert.equal(T[id].dashboardTheme, 'valuation', id);
    assert.match(T[id].modelling, /build_dcf/, id);
  }
  assert.match(T['03'].modelling, /sensitivity/);
});

test('04 technical: both wordings reach the technical panel', () => {
  for (const id of ['04', '04b']) {
    assert.deepEqual(T[id].families, ['technical'], id);
    assert.equal(T[id].technicalPanel, true, id);
    assert.equal(T[id].dashboardTheme, 'technical', id);
  }
});

test('05 government: government family and theme for both wordings', () => {
  for (const id of ['05', '05b']) {
    assert.deepEqual(T[id].families, ['government'], id);
    assert.equal(T[id].dashboardTheme, 'government', id);
  }
  assert.equal(T['05'].computed, true);
});

test('methodology card: country wording only for a country ranking', () => {
  const agency = RB.methodologyLines({
    rank: {
      id: 'pltr_agency',
      title: 'FY2026 obligations by awarding agency',
      rows: [
        { label: 'DoD', value: 1 },
        { label: 'DHS', value: 2 },
      ],
      method: 'Sum of obligations',
    },
  });
  assert.doesNotMatch(agency[0].text, /country/);
  assert.match(agency[0].text, /^FY2026 obligations by awarding agency:/);
  const macro = RB.methodologyLines({
    rank: { id: 'macro_rank_policy_rate', title: 'Highest policy interest rate', rows: [] },
  });
  assert.match(macro[0].text, /^Rank by each country's latest observation \(highest first\)/);
});

test('KPI strip: measure-led when several measures exist, unchanged otherwise', () => {
  const metrics = [
    {
      id: 'rsi',
      label: 'RSI (14)',
      value: 28.4,
      unit: 'index',
      period: { label: 'Sep 1 to Nov 27, 2026' },
    },
    { id: 'vs50', label: 'Price versus 50-day average', value: -0.123, unit: 'pct' },
  ];
  const kpis = RB.boardKpis({ metrics, run: { confidence: 'medium' } });
  const q = RB.kpiQuartet({
    kpis,
    spec: { subject: { kind: 'company', id: 'NVDA', label: 'NVIDIA' } },
    metrics,
  });
  assert.deepEqual(
    q.map((t) => t.id),
    ['metric', 'measure:vs50', 'confidence'],
    'no "1 Company screened" or "Not run" filler',
  );
  /* Without the metrics list (or with one measure) the 6.7 quartet is unchanged. */
  assert.equal(RB.kpiQuartet({ kpis, spec: null }).length, 4);
  assert.equal(RB.kpiQuartet({ kpis, metrics: metrics.slice(0, 1) }).length, 4);
});

test('no model call was made', () => {
  assert.equal(llmRequests.length, 0);
});
