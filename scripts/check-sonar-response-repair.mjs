/**
 * Sonar response-experience repair (Nov 29 2026): the integration from a finished research
 * state to the composed dashboard, for the report shape that used to bypass it (an
 * investment memo, such as a DCF request), plus follow-ups, coverage, navigation and the
 * single-model figures the writer reads.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-response-repair.mjs
 *
 * Deterministic: no network, no model call (the no-LLM guard fails the run on any request).
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const C = await import('../src/lib/sonar/dashboard/compose.js');
const T = await import('../src/lib/sonar/dashboard/tasks.js');
const Fx = await import('../src/lib/sonar/dashboard/fixtures.js');
const VP = await import('../src/lib/sonar/dashboard/valuation-parts.js');
const TX = await import('../src/lib/sonar/dashboard/technical.js');
const FU = await import('../src/lib/sonar/dashboard/followups.js');
const CV = await import('../src/lib/sonar/dashboard/coverage.js');
const RB = await import('../src/lib/sonar/research-board.js');
const PM = await import('../src/lib/sonar/plain-method.js');
const V = await import('../src/lib/sonar/valuation/model.js');
const VM = await import('../src/lib/sonar/valuation/metrics.js');
const P = await import('../src/lib/sonar/finmodel/plan.js');
const FF = await import('../src/lib/sonar/finmodel/followup.js');
const { planPresentation } = await import('../src/lib/sonar/presentation/planner.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const DCF_Q =
  'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.';

function model(question, ticker = 'MSFT') {
  return V.buildValuationModel({
    history: {
      asOf: '2026-11-29',
      lookbackYears: 5,
      metrics: [],
      coverage: {},
      ttm: { revenue: 281.7e9, operatingIncome: 128e9, da: 34e9, capex: 64e9, netIncome: 101e9 },
      current: { sharesDiluted: 7.47e9, debt: 60e9, cash: 94e9, marketCap: 3.6e12, price: 482 },
      growth: { revenue3y: 0.14 },
      capexHistory: [
        { period: 'FY2026', capexPct: 0.227, daPct: 0.121 },
        { period: 'FY2025', capexPct: 0.19, daPct: 0.105 },
        { period: 'FY2024', capexPct: 0.142, daPct: 0.093 },
      ],
    },
    market: { beta: 0.9, riskFree: 0.042 },
    meta: { currency: 'USD', industry: 'Software - Infrastructure', sector: 'Technology', ticker },
    subject: { industry: 'Software - Infrastructure' },
    question,
  });
}

/* The board's candidate pool for a finished state (ResearchBoard's composedPool, no nodes). */
function candidates(state) {
  const plan = planPresentation(state.analysis.visualizations, {
    intent: state.analysis.intent,
    findings: state.report.keyFindings,
    depth: state.plan.spec.depth,
    spec: state.plan.spec,
  });
  return [
    { id: 'exec', type: 'desk_summary' },
    { id: 'kpis', type: 'kpi_strip', tiles: state.analysis.metrics.length + 1 },
    { id: 'findings', type: 'findings' },
    { id: 'team', type: 'research_team' },
    ...VP.valuationCandidates(state.panels?.valuation || null),
    TX.technicalCandidate(state.panels?.technical),
    ...plan.items.map((it) => ({
      id: `chart:${it.id}`,
      type: 'visual',
      vis: it.vis,
      componentId: it.componentId,
      role: it.role,
      state: it.state,
      views: it.views,
      title: it.title || it.vis?.title,
    })),
    { id: 'limits', type: 'methodology' },
  ].filter(Boolean);
}
const fixture = (key) => Fx.DASHBOARD_FIXTURES.find((f) => f.key === key);
function compose(key, depth = 'standard') {
  const f = fixture(key);
  const state = f.build(f.needsValuation ? model(f.valuationQuestion, f.valuationTicker) : null);
  const spec = C.composeDashboard({
    question: state.run.researchQuestion,
    intent: state.analysis.intent,
    spec: state.plan.spec,
    depth,
    candidates: candidates(state),
  });
  return { state, spec };
}

/* ── root cause: a memo bypassed the board ──────────────────────────────── */

test('an investment memo is a board report (it used to skip the board and the composer)', () => {
  const { state } = compose('msft-dcf-memo');
  assert.equal(state.report.format, 'investment_memo');
  assert.equal(RB.isBoardReport(state.report), true);
  assert.equal(RB.isBoardReport({ format: 'investment_memo' }), false, 'no answer, no board');
  assert.equal(RB.isBoardReport(null), false);
  const rep = read('src/components/sonar/research/ResearchReport.jsx');
  assert.match(rep, /const board = isBoardReport\(report\)/);
  assert.match(rep, /supporting=\{memoNode\}/);
  assert.match(rep, /hideView \/>/, 'the memo does not restate the Desk Summary conclusion');
  const run = read('src/components/sonar/DeepResearch.jsx');
  assert.match(run, /const boardUp = isBoardReport\(doneReport\)/);
  assert.match(run, /const onBoard = isBoardReport\(state\.report\)/);
  assert.ok(!/format !== 'investment_memo'/.test(run + rep), 'no memo bypass left');
});

/* ── the Microsoft DCF regression case, end to end ──────────────────────── */

test('Microsoft DCF memo: state -> candidates -> composed spec covers every requested dimension', () => {
  const { state, spec } = compose('msft-dcf-memo', 'deep');
  assert.deepEqual(C.validateDashboardSpec(spec), { ok: true, errors: [] });
  assert.equal(spec.researchIntent, 'valuation');
  const ids = spec.cards.map((c) => c.id);
  assert.equal(ids[0], 'exec', 'one Desk Summary, first');
  assert.equal(
    ids.filter((i) => spec.cards.find((c) => c.id === i).type === 'desk_summary').length,
    1,
  );
  for (const id of [
    'valuation-kpis',
    'valuation-summary',
    'valuation-forecast',
    'valuation-capex',
    'valuation-sensitivity',
    'valuation-scenarios',
    'valuation-assumptions',
  ])
    assert.ok(ids.includes(id), id);
  /* Reading order: the headline figures, then the bridge, cash flow, capex and its grid. */
  assert.ok(ids.indexOf('valuation-kpis') < ids.indexOf('valuation-summary'));
  assert.ok(ids.indexOf('valuation-forecast') < ids.indexOf('valuation-capex'));
  assert.ok(ids.indexOf('valuation-capex') < ids.indexOf('valuation-sensitivity'));
  assert.ok(ids.indexOf('valuation-sensitivity') < ids.indexOf('valuation-scenarios'));
  /* The generic metric strip follows the valuation figures. */
  assert.ok(ids.indexOf('kpis') > ids.indexOf('valuation-assumptions'));
  const cov = CV.compositionCoverage({ question: DCF_Q, spec, rendered: ids });
  assert.deepEqual(
    cov.requested.map((d) => d.id).sort(),
    ['capex', 'dcf', 'fcf', 'sensitivity', 'terminal', 'wacc'].sort(),
  );
  assert.equal(cov.complete, true, JSON.stringify(cov.requested));
  /* The capex grid is the one the question names. */
  assert.equal(state.panels.valuation.modelling.plan.preferredSensitivity, 'capexMargin');
  /* A capex row pairs the capex card (5) with the capex grid (7). */
  const capex = spec.cards.find((c) => c.id === 'valuation-capex');
  const sens = spec.cards.find((c) => c.id === 'valuation-sensitivity');
  assert.equal(capex.row, sens.row);
  assert.equal(capex.span.wide + sens.span.wide, 12);
});

test('a thin dashboard for a rich DCF question is not counted as complete', () => {
  const spec = C.composeDashboard({
    question: DCF_Q,
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      { id: 'kpis', type: 'kpi_strip', tiles: 2 },
      { id: 'findings', type: 'findings' },
    ],
  });
  const cov = CV.compositionCoverage({
    question: DCF_Q,
    spec,
    rendered: spec.cards.map((c) => c.id),
  });
  assert.equal(cov.complete, false);
  assert.ok(cov.requested.every((d) => d.status === 'missing' && d.reason === 'missing_data'));
  /* Selected but not rendered: a renderer failure, never silently complete. */
  const full = compose('msft-dcf-memo').spec;
  const cov2 = CV.compositionCoverage({ question: DCF_Q, spec: full, rendered: ['exec'] });
  assert.ok(cov2.requested.some((d) => d.reason === 'renderer_failure'));
});

test('a valuation question without capex emphasis gets a different supporting set', () => {
  const plain = C.composeDashboard({
    question: "What is Microsoft's intrinsic value?",
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      ...VP.valuationCandidates(model("What is Microsoft's intrinsic value?")),
    ],
  });
  const ids = plain.cards.map((c) => c.id);
  assert.ok(!ids.includes('valuation-capex'));
  assert.ok(ids.includes('valuation-kpis') && ids.includes('valuation-sensitivity'));
  assert.equal(P.planModelling("What is Microsoft's intrinsic value?").preferredSensitivity, null);
  assert.equal(
    P.planModelling('Show the sensitivity to the discount rate').preferredSensitivity,
    'waccTerminalGrowth',
  );
  assert.equal(
    P.planModelling('What happens if margins improve?').preferredSensitivity,
    'growthMargin',
  );
});

test('the Research Composer narrative becomes collapsed supporting detail when valuation cards answer', () => {
  const spec = C.composeDashboard({
    question: DCF_Q,
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      { id: 'composition', type: 'composition_result' },
      ...VP.valuationCandidates(model(DCF_Q)),
    ],
  });
  const comp = spec.cards.find((c) => c.id === 'composition');
  assert.equal(comp.supporting, true);
  const ids = spec.cards.map((c) => c.id);
  assert.ok(ids.indexOf('composition') > ids.indexOf('valuation-assumptions'));
  /* Without valuation cards it keeps its place right under the Desk Summary. */
  const lobby = C.composeDashboard({
    question: 'Who is lobbying hardest on AI regulation?',
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      { id: 'composition', type: 'composition_result' },
    ],
  });
  assert.equal(lobby.cards[1].id, 'composition');
  assert.equal(lobby.cards[1].supporting, false);
  assert.match(read('src/components/sonar/research/ResearchBoard.jsx'), /card\.supporting \?/);
});

/* ── one model: the writer and the cards read the same figures ──────────── */

test('the writer reads the 6.6 figures the cards show (no second set of scenario values)', () => {
  const m = model(DCF_Q);
  const met = Object.fromEntries(VM.valuationMetrics(m).map((x) => [x.id, x.value]));
  const r = m.modelling.dcf.result;
  const sc = Object.fromEntries(m.modelling.scenarios.map((s) => [s.id, s.perShare]));
  assert.equal(met.dcf_value_per_share, Math.round(r.perShare * 100) / 100);
  for (const id of ['bear', 'base', 'bull'])
    assert.equal(met[`dcf_${id}_per_share`], Math.round(sc[id] * 100) / 100, id);
  assert.equal(met.dcf_terminal_share, Math.round(r.terminal.shareOfEv * 1e4) / 1e4);
  assert.ok(met.dcf_fcff_y1 > 0 && met.dcf_enterprise_value > 0);
  /* A model without the 6.6 result keeps the v2 metrics (older saved runs). */
  const legacy = { ...m, modelling: null };
  assert.ok(VM.valuationMetrics(legacy).some((x) => x.id === 'dcf_value_per_share'));
});

test('the capex intensity card reads verified ratios and the live model only', () => {
  const m = model(DCF_Q);
  assert.deepEqual(
    m.history.capexHistory.map((h) => h.period),
    ['FY2026', 'FY2025', 'FY2024'],
  );
  const wb = read('src/components/sonar/valuation/ModellingWorkbench.jsx');
  const capex = wb.slice(
    wb.indexOf('export function CapexCashFlow'),
    wb.indexOf('/** A single workbench part'),
  );
  assert.match(capex, /w\?\.live\?\.result \|\| w\?\.m\?\.dcf\?\.result/);
  assert.ok(!/recalculate\(|fetch\(|Math\.random/.test(capex), 'a view, never a calculation');
  assert.match(capex, /Model projection/);
  const kpis = wb.slice(
    wb.indexOf('export function ValuationKpis'),
    wb.indexOf('export function CapexCashFlow'),
  );
  assert.match(
    kpis,
    /mk\.verified && num\(mk\.price\)/,
    'the market comparison only from a verified price',
  );
  assert.match(kpis, /'Withheld'/);
});

/* ── follow-ups ─────────────────────────────────────────────────────────── */

test('follow-ups: query-aware, executable, model changes reuse the snapshot, no duplicates', () => {
  const v = FU.valuationFacts(model(DCF_Q));
  const dcf = FU.suggestFollowUps({
    question: DCF_Q,
    theme: 'valuation',
    subject: { kind: 'company', id: 'MSFT', label: 'Microsoft' },
    valuation: v,
  });
  assert.equal(dcf.length, 4);
  const models = dcf.filter((s) => s.kind === 'model');
  assert.ok(models.length >= 2);
  for (const s of models) assert.equal(FF.parseAssumptionChanges(s.q).unrecognized, false, s.q);
  assert.ok(dcf.some((s) => /WACC/.test(s.q)) && dcf.some((s) => /capex/.test(s.q)));
  const tech = FU.suggestFollowUps({
    question: 'Is NVIDIA technically oversold?',
    theme: 'technical',
    subject: { label: 'NVIDIA' },
  });
  assert.ok(
    tech.length >= 3 && tech.every((s) => s.kind !== 'model'),
    'no model change without a model',
  );
  const gov = FU.suggestFollowUps({
    question: 'How dependent is Palantir on government contracts?',
    theme: 'government',
    subject: { label: 'Palantir' },
  });
  assert.ok(gov.some((s) => /agenc/i.test(s.q)) && gov.some((s) => /coverage/i.test(s.q)));
  const own = FU.suggestFollowUps({
    question: 'How has institutional ownership of Apple changed?',
    theme: 'ownership',
    subject: { label: 'Apple' },
  });
  assert.ok(
    own.every((s) => !FU.nearDuplicate(s.q, 'How has institutional ownership of Apple changed?')),
  );
  const macro = FU.suggestFollowUps({
    question: 'How do interest rates affect the US dollar?',
    theme: 'macro',
  });
  assert.ok(macro.length >= 2 && macro.every((s) => /US dollar/.test(s.q)));
  /* Different questions, different suggestions. */
  assert.notDeepEqual(
    tech.map((s) => s.q),
    gov.map((s) => s.q),
  );
  const src = read('src/lib/sonar/dashboard/followups.js');
  assert.ok(!/fetch\(|anthropic|callModel/i.test(src), 'no request or model call');
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(rb, /sug\.kind === 'model' \|\| sug\.kind === 'ask'\) && onAskFollowUp/);
  assert.match(
    rb,
    /parentRunId: runId/,
    'a model change goes to this run, so the snapshot is reused',
  );
});

/* ── themes across research families ───────────────────────────────────── */

test('ten research families resolve to distinct, appropriate dashboards', () => {
  const keys = [
    'msft-dcf-memo',
    'nvda-technical',
    'pltr-government',
    'ai-lobbying',
    'aapl-ownership',
    'rates-dollar',
    'nvda-succession',
    'megacap-compare',
    'aapl-supply-chain',
    'geo-exposure',
  ];
  const out = Object.fromEntries(keys.map((k) => [k, compose(k).spec]));
  const themes = Object.fromEntries(keys.map((k) => [k, out[k].researchIntent]));
  assert.deepEqual(themes, {
    'msft-dcf-memo': 'valuation',
    'nvda-technical': 'technical',
    'pltr-government': 'government',
    'ai-lobbying': 'lobbying',
    'aapl-ownership': 'ownership',
    'rates-dollar': 'macro',
    'nvda-succession': 'leadership',
    'megacap-compare': 'comparison',
    'aapl-supply-chain': 'risk',
    'geo-exposure': 'risk',
  });
  for (const k of keys) {
    assert.deepEqual(C.validateDashboardSpec(out[k]), { ok: true, errors: [] }, k);
    assert.equal(out[k].cards[0].type, 'desk_summary', k);
  }
  /* No two families share the same card arrangement. */
  const shapes = keys.map((k) => out[k].cards.map((c) => c.id).join('|'));
  assert.equal(new Set(shapes).size, keys.length);
  /* A risk question keeps its exposure chart (it was rejected as unrelated before). */
  assert.ok(out['aapl-supply-chain'].cards.some((c) => c.id === 'chart:aapl_sup_geo'));
  assert.equal(T.classifyTasks({ question: 'Who owns Apple?' }).theme, 'ownership');
  assert.equal(
    T.classifyTasks({ question: 'Who could succeed Jensen Huang?' }).theme,
    'leadership',
  );
});

/* ── navigation, toolbar, layout ───────────────────────────────────────── */

test('query-aware navigation lists the rendered valuation and chart cards', () => {
  const { spec } = compose('msft-dcf-memo');
  const cells = spec.cards.map((c) => ({
    id: c.id,
    section: c.family === 'valuation' ? 'valuation' : c.type === 'visual' ? 'charts' : 'answer',
  }));
  const anchors = new Map([['valuation-kpis', 'sa-valuation']]);
  const nav = CV.subNavFor(cells, spec, anchors);
  const labels = nav.map((n) => n.label);
  for (const l of ['Cash flow', 'Capex intensity', 'Sensitivities', 'Scenarios', 'Assumptions'])
    assert.ok(labels.includes(l), l);
  assert.ok(nav.every((n) => n.parent === 'valuation' && /^sa-/.test(n.id)));
  /* Every entry points at a card on the page. */
  assert.ok(nav.every((n) => cells.some((c) => c.id === n.cardId)));
  const frame = read('src/components/sonar/SonarAnswerFrame.jsx');
  assert.match(frame, /className="san-sublist"/);
});

test('the contents menu starts level with the toolbar; tools and follow-ups on every board', () => {
  const css = read('src/components/sonar/sonar-answer-frame.css');
  assert.match(css, /top: var\(--san-sticky-top, calc\(var\(--navbar-height, 64px\) \+ 16px\)\)/);
  const frame = read('src/components/sonar/SonarAnswerFrame.jsx');
  assert.match(frame, /Math\.min\(header, natural\)/, 'never lower than the frame top');
  assert.match(frame, /getElementById\('mainNav'\)/, 'still clears a fixed header');
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(rb, /tools=\{tools\}/);
  assert.match(rb, /className="srb-card srb-suggest"/);
  const board = read('src/components/sonar/research/research-board.css');
  assert.match(
    board,
    /\.srb > \.srb-block \{[^}]*background: var\(--srb-panel\)/,
    'deep blocks are opaque',
  );
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(board));
});

test('internal field names become plain words in the answer', () => {
  assert.equal(
    PM.plainMethod('LongTermDebtNoncurrent + LongTermDebtCurrent'),
    'long-term debt (non-current) plus current portion of long-term debt',
  );
  assert.equal(PM.plainMethod('As reported'), 'As reported');
  const lines = RB.methodologyLines({
    metrics: [{ label: 'Total debt', method: 'LongTermDebtNoncurrent + DebtCurrent' }],
  });
  assert.ok(!/LongTermDebt/.test(lines[0].text));
  /* The exact lineage stays in the data (and the detailed methodology). */
  assert.match(read('src/lib/sonar/composer/execute.js'), /debtBasis,/);
});

test('no request or model call during the suite', () => {
  assert.equal(llmRequests.length, 0);
});
