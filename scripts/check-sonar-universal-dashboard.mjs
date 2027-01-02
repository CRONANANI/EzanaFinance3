/**
 * Sonar universal dashboard repair (Nov 29 2026): the approved shell (four KPI cards above
 * the Desk Summary, chart-first rows), the DCF primitives on one live model, coverage that
 * counts only visible cards, the DOM visibility audit and the 80% background-only surfaces.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-universal-dashboard.mjs
 *
 * Deterministic: no network, no model call.
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { REGIONS } from '../src/lib/sonar/dashboard/skeleton.js';

const C = await import('../src/lib/sonar/dashboard/compose.js');
const VP = await import('../src/lib/sonar/dashboard/valuation-parts.js');
const CV = await import('../src/lib/sonar/dashboard/coverage.js');
const VIS = await import('../src/lib/sonar/dashboard/visibility.js');
const RB = await import('../src/lib/sonar/research-board.js');
const V = await import('../src/lib/sonar/valuation/model.js');
const F = await import('../src/lib/sonar/finmodel/index.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const DCF_Q =
  'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.';

function model(question = DCF_Q) {
  return V.buildValuationModel({
    history: {
      asOf: '2026-11-29',
      lookbackYears: 5,
      metrics: [],
      coverage: {},
      ttm: { revenue: 281.7e9, operatingIncome: 128e9, da: 34e9, capex: 64e9, netIncome: 101e9 },
      current: { sharesDiluted: 7.47e9, debt: 60e9, cash: 94e9, marketCap: 3.6e12, price: 482 },
      growth: { revenue3y: 0.14 },
      capexHistory: [],
    },
    market: { beta: 0.9, riskFree: 0.042 },
    meta: { currency: 'USD', ticker: 'MSFT' },
    subject: {},
    question,
  });
}
const compose = (q, m = model(q), extra = []) =>
  C.composeDashboard({
    question: q,
    candidates: [{ id: 'exec', type: 'desk_summary' }, ...extra, ...VP.valuationCandidates(m)],
  });

/* ── 1, 2. the KPI quartet ─────────────────────────────────────────────── */

/* Dec 31 2026, owner's decision: the answer comes first, then its figures, and a figure about the
   run (confidence, checks, "1 company screened") is in the methodology section, not a tile. */
test('the key measures follow the answer, and only figures about the subject are shown', () => {
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  /* Jan 1 2027: the parts of a page come in one order, and the figures are the second of them. */
  assert.deepEqual(
    REGIONS.slice(0, 3).map((r) => r.id),
    ['answer', 'metrics', 'primary'],
  );
  assert.match(rb, /b\.id === 'metrics' \? \(\s*<div className="srb-kpi-row"/);
  assert.match(rb, /metrics: quartet\.length > 0/);
  /* Jan 2 2027: one strip for every kind of answer (AnswerFigures.jsx). */
  assert.match(rb, /<AnswerFigures\b/);
  assert.match(
    read('src/components/sonar/AnswerFigures.jsx'),
    /<SummaryMetrics label=\{label\}/,
    "the app's own summary metrics",
  );
  assert.match(rb, /false\n\s*\? \{ id: 'kpis'/, 'no generic KPI strip inside the grid');
  const q = RB.kpiQuartet({
    kpis: RB.boardKpis({
      metrics: [
        {
          id: 'rev',
          label: 'Revenue, trailing twelve months',
          value: 281.7e9,
          unit: 'USD',
          period: { label: 'TTM to Sep 30, 2026' },
        },
      ],
      run: { confidence: 'medium' },
      team: {
        audit: {
          total: 11,
          passed: 9,
          checks: [
            { id: 'a', label: 'Every figure has a period', pass: false },
            { id: 'b', label: 'Data that is not current is flagged', pass: false },
          ],
        },
      },
    }),
    spec: { subject: { kind: 'company', id: 'MSFT', label: 'Microsoft' } },
    audit: {
      total: 11,
      passed: 9,
      checks: [
        { id: 'a', label: 'Every figure has a period', pass: false },
        { id: 'b', label: 'Data that is not current is flagged', pass: false },
      ],
    },
  });
  assert.deepEqual(
    q.map((t) => t.id),
    ['metric', 'confidence', 'universe', 'checks'],
  );
  assert.equal(q[1].value, 'MEDIUM', 'a confidence class, never a percentage');
  assert.equal(q[2].value, '1');
  assert.equal(q[2].label, 'Company screened');
  assert.equal(q[3].value, '9 of 11');
  assert.deepEqual(q[3].failed, [
    'Every figure has a period',
    'Data that is not current is flagged',
  ]);
  assert.equal(q[3].href, '#sa-methodology');
  assert.deepEqual(
    RB.informativeTiles(q).map((t) => t.id),
    ['metric'],
  );
  assert.equal(RB.informativeTiles([{ id: 'universe', value: '52' }]).length, 1);
  assert.equal(RB.metricTone({ label: 'Total debt', value: '+$2B' }), null);
  assert.equal(RB.metricTone({ label: 'One-year return', value: '-4.1%' }), 'neg');
});

test('the KPI slots adapt to macro, comparison and qualitative answers without fake values', () => {
  const macro = RB.kpiQuartet({ kpis: [], spec: { subject: null }, evidenceCount: 6 });
  assert.equal(macro[0].value, 'No headline figure');
  assert.equal(macro[0].muted, true);
  assert.equal(macro[1].value, 'Not rated');
  assert.equal(macro[2].label, 'Sources reviewed');
  assert.equal(macro[2].value, '6');
  assert.equal(macro[3].value, 'Not run');
  const cmp = RB.kpiQuartet({ spec: { comparison: { subjects: ['MSFT', 'GOOGL', 'AMZN'] } } });
  assert.equal(cmp[2].value, '3');
  assert.equal(cmp[2].label, 'Entities compared');
  const none = RB.kpiQuartet({});
  assert.equal(none.length, 4);
  assert.equal(none[2].value, 'None');
});

/* ── 3, 4, 5. chart-first composition and coverage ─────────────────────── */

test('Microsoft DCF: the approved rows, visible, right after the Desk Summary', () => {
  const sp = compose(DCF_Q);
  assert.deepEqual(C.validateDashboardSpec(sp), { ok: true, errors: [] });
  const by = Object.fromEntries(sp.cards.map((c) => [c.id, c]));
  const row = (id) => by[id].row;
  assert.equal(sp.cards[0].id, 'exec');
  assert.equal(sp.cards[1].id, 'valuation-cashflow', 'the primary chart follows the Desk Summary');
  /* Jan 2 2027, the owner's layout directive: the assumptions stand beside the cash-flow chart they drive. A full
     row each left half of the page empty. */
  assert.ok(by['valuation-cashflow'].span.wide >= 7);
  assert.equal(row('valuation-cashflow'), row('valuation-editor'));
  assert.ok(row('valuation-cashflow') < row('valuation-capex'), 'cash flow leads');
  assert.equal(by['valuation-capex'].span.wide, 6);
  assert.equal(by['valuation-sensitivity'].span.wide, 6);
  assert.equal(row('valuation-capex'), row('valuation-sensitivity'));
  /* The short cards share rows or stand under a neighbour. None is a narrow card alone in its row. */
  for (const id of ['valuation-scenario_tiles', 'valuation-bridge', 'valuation-terminal'])
    assert.ok(
      by[id].stack || sp.cards.filter((c) => c.row === row(id)).length > 1,
      `${id} is not alone`,
    );
  for (const id of ['valuation-forecast', 'valuation-scenarios', 'valuation-assumptions'])
    assert.equal(by[id].supporting, true, `${id} is collapsed model detail`);
  for (const t of ['valuation-kpis', 'valuation-summary'])
    assert.equal(sp.rejected.find((r) => r.id === t)?.reason, 'covered_by_primitives');
  const cov = CV.compositionCoverage({
    question: DCF_Q,
    spec: sp,
    rendered: sp.cards.map((c) => c.id),
  });
  assert.equal(cov.complete, true, JSON.stringify(cov.requested));
});

test('a Research Composer narrative never sits between the Desk Summary and the charts', () => {
  const sp = compose(DCF_Q, model(), [{ id: 'composition', type: 'composition_result' }]);
  const ids = sp.cards.map((c) => c.id);
  assert.ok(ids.indexOf('composition') > ids.indexOf('valuation-terminal'));
  assert.equal(sp.cards.find((c) => c.id === 'composition').supporting, true);
});

test('coverage counts only visible cards; collapsed detail does not cover a dimension', () => {
  const sp = compose(DCF_Q);
  const hidden = {
    ...sp,
    cards: sp.cards.map((c) =>
      c.id === 'valuation-scenario_tiles' ? { ...c, supporting: true } : c,
    ),
  };
  const q = 'Show the bull and bear scenarios for the DCF';
  const cov = CV.compositionCoverage({
    question: q,
    spec: hidden,
    rendered: hidden.cards.map((c) => c.id),
  });
  assert.equal(cov.requested.find((d) => d.id === 'scenarios').status, 'missing');
});

test('a valuation question without capex composes differently; a technical one has no valuation', () => {
  const plain = compose("What is Microsoft's intrinsic value?");
  const ids = plain.cards.map((c) => c.id);
  assert.ok(!ids.includes('valuation-capex'));
  assert.ok(
    plain.cards.find((c) => c.id === 'valuation-sensitivity').span.wide >= 7,
    'without the capex chart the grid keeps at least seven twelfths',
  );
  const tech = compose('Is NVIDIA technically oversold?');
  assert.ok(!tech.cards.some((c) => c.family === 'valuation'));
});

/* ── 8, 9. one valuation basis across every card ───────────────────────── */

test('base scenario, bridge, sensitivity and terminal card read one live result', () => {
  const m = model();
  const spec = m.modelling.dcf.snapshot.spec;
  for (const edits of [{}, { assumptions: { wacc: { value: 0.1, source: 'user_provided' } } }]) {
    const live = F.recalculate(spec, edits);
    const r = live.result;
    const base = live.scenarios.find((s) => s.id === 'base').perShare;
    const cell = Object.values(live.sensitivity)
      .flatMap((t) => (t.cells || []).flat())
      .find((c) => c && c.base);
    assert.ok(Math.abs(base - r.perShare) < 1e-9, 'scenario tile = bridge per share');
    assert.ok(Math.abs(cell.value - r.perShare) < 1e-9, 'sensitivity base cell = bridge per share');
    assert.ok(
      Math.abs(r.pvForecast + r.terminal.pv - r.enterpriseValue) < 1,
      'EV = PV FCFF + PV TV (the bridge and the ring)',
    );
    assert.ok(
      Math.abs(r.terminal.pv / r.enterpriseValue - r.terminal.shareOfEv) < 1e-9,
      'terminal share is PV TV over EV',
    );
  }
  const wb = read('src/components/sonar/valuation/ModellingWorkbench.jsx');
  for (const fn of [
    'CashFlowTrend',
    'ValuationEditor',
    'ScenarioTiles',
    'EquityBridge',
    'TerminalValue',
  ]) {
    const body = wb.slice(
      wb.indexOf(`export function ${fn}`),
      wb.indexOf('export function', wb.indexOf(`export function ${fn}`) + 10),
    );
    assert.match(body, /useWorkbench\(\)/, `${fn} reads the shared state`);
    assert.ok(
      !/recalculate\(|runDcf|fetch\(|Math\.random/.test(body),
      `${fn} never calculates or fetches`,
    );
  }
  assert.match(wb, /'Withheld'|withheld/);
});

test('reported FCF and model FCFF are two series, never one line', () => {
  const wb = read('src/components/sonar/valuation/ModellingWorkbench.jsx');
  const body = wb.slice(
    wb.indexOf('export function CashFlowTrend'),
    wb.indexOf('export function ValuationEditor'),
  );
  assert.match(body, /path\('reported'\)/);
  assert.match(body, /path\('model'\)/);
  assert.match(body, /is-dash/);
  assert.match(body, /FCF, reported \(OCF minus capex\)/);
});

/* ── 5. DOM visibility, classified ─────────────────────────────────────── */

test('visibility audit: mounted, open, sized and carrying data', () => {
  assert.deepEqual(VIS.classifyVisibility({ mounted: false }), {
    visible: false,
    reason: 'not_mounted',
  });
  assert.equal(
    VIS.classifyVisibility({ mounted: true, collapsed: true, width: 900, height: 58 }).reason,
    'collapsed',
  );
  assert.equal(
    VIS.classifyVisibility({ mounted: true, width: 0, height: 300 }).reason,
    'zero_size',
  );
  assert.equal(
    VIS.classifyVisibility({ mounted: true, width: 760, height: 420, marks: 14 }).reason,
    'visible_with_data',
  );
  assert.equal(
    VIS.classifyVisibility({ mounted: true, width: 380, height: 420 }).reason,
    'visible_no_chart',
  );
  const insp = read('src/components/sonar/dashboard/SonarCompositionInspector.jsx');
  assert.match(insp, /measureBoard\(root, spec\)/);
  assert.ok(
    !/fetch\(|console\.log/.test(read('src/lib/sonar/dashboard/visibility.js')),
    'reads the DOM, sends nothing',
  );
});

/* ── 13. 80% surfaces on the background only ───────────────────────────── */

test('cards are 80% opaque on their background; text and charts stay opaque', () => {
  const css = read('src/components/sonar/research/research-board.css');
  /* Dec 1 2026 (glass card refinement): the transparent research card veil leads, then the
     opaque canonical card, then the 80% panel outside the Sonar scope. */
  assert.match(
    css,
    /--srb-panel: var\(\s*--sonar-card-surface,\s*var\(--sonar-card, color-mix\(in srgb, var\(--sonar-surface\) 80%, transparent\)\)\s*\);/,
  );
  assert.ok(!/\.srb-card\s*\{[^}]*\bopacity\s*:/.test(css), 'never opacity on a whole card');
  /* Dec 1 2026: no board scrim; the cards are transparent veils over the Sonar ground. */
  assert.match(css, /\.force-dark-theme \.srb \{[^}]*background: transparent;/, 'no scrim');
  const v = read('src/components/sonar/valuation/valuation.css');
  assert.match(
    v,
    /\.force-dark-theme \.srb \.vsn-card \{ background: var\(--srb-panel\); \}|\.force-dark-theme \.srb \.vsn-card \{\s*background: var\(--srb-panel\);\s*\}/,
  );
});

test('a DCF question without a model says why, right under the Desk Summary', () => {
  const q = DCF_Q;
  const std = CV.valuationGap({ question: q, hasModel: false, depth: 'standard' });
  assert.equal(std.code, 'requires_deep_research');
  assert.equal(std.deep, true);
  assert.deepEqual(
    std.dims.sort(),
    [
      'Capex intensity',
      'DCF valuation',
      'Discount rate',
      'Free cash flow',
      'Sensitivity',
      'Terminal value',
    ].sort(),
  );
  assert.equal(
    CV.valuationGap({ question: q, origin: 'history', depth: 'deep' }).code,
    'history_text_only',
  );
  assert.equal(
    CV.valuationGap({ question: q, depth: 'deep', status: { state: 'unavailable', reason: 'x' } })
      .reason,
    'x',
  );
  assert.equal(CV.valuationGap({ question: q, hasModel: true }), null);
  assert.equal(
    CV.valuationGap({ question: 'Who owns Apple?' }),
    null,
    'only when the model was asked for',
  );
  const sp = C.composeDashboard({
    question: q,
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      { id: 'findings', type: 'findings' },
      { id: 'valuation-gap', type: 'valuation_gap' },
    ],
  });
  assert.equal(sp.cards[1].id, 'valuation-gap');
  const cov = CV.compositionCoverage({
    question: q,
    spec: sp,
    rendered: sp.cards.map((c) => c.id),
    gap: std,
  });
  assert.ok(cov.requested.every((d) => d.reason === 'requires_deep_research'));
  /* The engine waits for an asked-for model and says when it could not be built. */
  const eng = read('src/lib/sonar/engine/engine.js');
  assert.match(eng, /const valuationWaitMs = modelAsked \? 6500 : 2000;/);
  assert.match(eng, /valuationStatus: \{\n\s*state: 'unavailable'/);
  assert.match(read('src/lib/sonar/saved.js'), /origin: 'history',/);
  assert.match(
    read('src/components/sonar/research/ResearchBoard.jsx'),
    /'valuation-gap': 'valuation_gap'/,
  );
});

test('no request or model call during the suite', () => {
  assert.equal(llmRequests.length, 0);
});
