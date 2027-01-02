/**
 * Sonar 6.7 intelligent dashboard composition: deterministic tests (Nov 29 2026).
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-7.mjs
 *
 * Covers the brief's section 25: card selection, data compatibility, layout, rendering
 * safety, performance and the eight acceptance scenarios (through the real presentation
 * planner, as the board runs it). No network, no database, no model calls: the no-LLM guard
 * fails the run on any provider request.
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const C = await import('../src/lib/sonar/dashboard/compose.js');
const G = await import('../src/lib/sonar/dashboard/grammar.js');
const T = await import('../src/lib/sonar/dashboard/tasks.js');
const K = await import('../src/lib/sonar/dashboard/cards.js');
const Fx = await import('../src/lib/sonar/dashboard/fixtures.js');
const { planPresentation } = await import('../src/lib/sonar/presentation/planner.js');
const V = await import('../src/lib/sonar/valuation/model.js');
const VP = await import('../src/lib/sonar/dashboard/valuation-parts.js');
const L = await import('../src/lib/sonar/dashboard/layout.js');
const TX = await import('../src/lib/sonar/dashboard/technical.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const series = (n, start = 100) =>
  Array.from({ length: n }, (_, i) => ({
    x: `2026-10-${String(i + 1).padStart(2, '0')}`,
    y: start + i,
  }));
const base = [
  { id: 'exec', type: 'desk_summary' },
  { id: 'kpis', type: 'kpi_strip', tiles: 3 },
  { id: 'findings', type: 'findings' },
  { id: 'limits', type: 'methodology' },
  { id: 'strip', type: 'sources' },
];
const visual = (id, vis, extra = {}) => ({ id, type: 'visual', vis: { id, ...vis }, ...extra });
const compose = (question, candidates, extra = {}) =>
  C.composeDashboard({ question, candidates: [...base, ...candidates], ...extra });
const ids = (spec) => spec.cards.map((c) => c.id);
const rejectedCode = (spec, id) => spec.rejected.find((r) => r.id === id)?.reason;

/* ── card selection ─────────────────────────────────────────────────────── */

test('a time-series question selects a time-series representation', () => {
  const s = compose('How has Apple revenue changed over time?', [
    visual('rev', { type: 'line', title: 'Revenue', unit: 'USD', series: series(8) }),
  ]);
  const card = s.cards.find((c) => c.id === 'rev');
  assert.equal(card.representation, 'time_series');
  assert.ok(s.tasks.some((t) => t.id === 'trend'));
});

test('a comparison question selects comparative charts', () => {
  const s = compose('Compare Microsoft, Alphabet and Amazon margins', [
    visual('m', {
      type: 'bars',
      title: 'Operating margin',
      unit: 'percent',
      rows: [
        { label: 'A', value: 1 },
        { label: 'B', value: 2 },
      ],
    }),
    visual('t', {
      type: 'table',
      title: 'Peers',
      columns: [{ key: 'a', label: 'A' }],
      rows: [{ a: 1 }, { a: 2 }],
    }),
  ]);
  assert.equal(s.researchIntent, 'comparison');
  assert.ok(ids(s).includes('m') && ids(s).includes('t'));
});

test('a distribution is selected only with enough observations', () => {
  const few = compose('What is the distribution of returns?', [
    visual('d', { type: 'histogram', title: 'Returns', values: [1, 2, 3, 4, 5] }),
  ]);
  assert.equal(rejectedCode(few, 'd'), 'distribution_too_few_observations');
  const many = compose('What is the distribution of returns?', [
    visual('d', {
      type: 'histogram',
      title: 'Returns',
      values: Array.from({ length: 40 }, (_, i) => i),
    }),
  ]);
  assert.ok(ids(many).includes('d'));
});

test('a sensitivity question selects a sensitivity matrix of calculated cells', () => {
  const cells = [
    [{ value: 410 }, { value: 380 }],
    [{ value: 450 }, { value: 405 }],
  ];
  const s = compose('What happens to Amazon valuation if margins improve?', [
    visual('sens', { type: 'sensitivity', title: 'Growth vs margin', cells }),
  ]);
  assert.ok(['sensitivity', 'valuation'].includes(s.researchIntent));
  assert.ok(ids(s).includes('sens'));
  const bad = compose('What happens to Amazon valuation if margins improve?', [
    visual('sens', {
      type: 'sensitivity',
      title: 'Growth vs margin',
      cells: [[{ value: 1 }, { value: null }]],
    }),
  ]);
  assert.equal(rejectedCode(bad, 'sens'), 'matrix_has_non_finite_cells');
});

test('an event question selects a timeline', () => {
  const s = compose('When did members of Congress trade NVIDIA?', [
    visual('ev', {
      type: 'events',
      title: 'Trades',
      events: [{ date: '2026-10-01', label: 'Buy' }],
    }),
  ]);
  assert.equal(s.cards.find((c) => c.id === 'ev').representation, 'events');
});

test('a qualitative answer gets no fabricated numeric chart', () => {
  const s = compose("Who could replace NVIDIA's CEO?", []);
  assert.equal(s.researchIntent, 'leadership');
  assert.equal(s.cards.filter((c) => c.type === 'visual').length, 0);
  assert.equal(s.cards[0].type, 'desk_summary');
});

test('a chart unrelated to a specific theme is rejected with a reason', () => {
  const s = compose('Is NVIDIA technically oversold?', [
    visual(
      'p',
      {
        type: 'line',
        title: 'NVIDIA daily close',
        metric: 'price',
        unit: 'USD',
        series: series(20),
      },
      { role: 'primary' },
    ),
    visual(
      'lob',
      {
        type: 'bars',
        title: 'Lobbying spend',
        unit: 'USD',
        rows: [
          { label: 'A', value: 3 },
          { label: 'B', value: 1 },
        ],
      },
      { role: 'primary' },
    ),
  ]);
  assert.ok(ids(s).includes('p'));
  assert.equal(rejectedCode(s, 'lob'), 'unrelated_to_question');
});

test('a share-price chart is not part of a valuation answer', () => {
  const s = compose("What is Microsoft's intrinsic value?", [
    visual(
      'px',
      {
        type: 'line',
        title: 'Microsoft daily close',
        metric: 'price',
        unit: 'USD',
        series: series(20),
      },
      { role: 'primary' },
    ),
    visual(
      'fcf',
      {
        type: 'line',
        title: 'Free cash flow',
        metric: 'free cash flow',
        unit: 'USD',
        series: series(8),
      },
      { role: 'primary' },
    ),
  ]);
  assert.equal(rejectedCode(s, 'px'), 'unrelated_to_question');
  assert.ok(ids(s).includes('fcf'));
});

/* ── data compatibility ─────────────────────────────────────────────────── */

test('no candlestick without open, high, low and close', () => {
  const s = compose('Is NVIDIA technically oversold?', [
    visual('c', { type: 'candlestick', title: 'Candles', series: series(20) }),
  ]);
  assert.equal(rejectedCode(s, 'c'), 'candlestick_without_ohlc');
  const ohlc = Array.from({ length: 5 }, (_, i) => ({
    x: `2026-10-0${i + 1}`,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
  }));
  assert.equal(G.grammarRejection({ type: 'candlestick', series: ohlc }), null);
});

test('no part-of-whole chart without valid composition data', () => {
  assert.equal(
    G.grammarRejection({
      type: 'donut',
      parts: [
        { label: 'a', value: 60 },
        { label: 'b', value: 55 },
      ],
    }),
    'composition_not_mutually_exclusive',
  );
  assert.equal(
    G.grammarRejection({
      type: 'donut',
      exclusive: true,
      total: 100,
      parts: [
        { label: 'a', value: 60 },
        { label: 'b', value: 55 },
      ],
    }),
    'composition_not_a_whole',
  );
  assert.equal(
    G.grammarRejection({
      type: 'donut',
      exclusive: true,
      total: 100,
      parts: [
        { label: 'a', value: 60 },
        { label: 'b', value: 40 },
      ],
    }),
    null,
  );
});

test('no dual-unit series unless transformed and labelled', () => {
  assert.equal(
    G.grammarRejection({ type: 'line', seriesUnits: ['percent', 'index'], series: series(5) }),
    'incompatible_units',
  );
  assert.equal(
    G.grammarRejection({
      type: 'line',
      seriesUnits: ['percent', 'index'],
      unitsTransformed: true,
      series: series(5),
    }),
    null,
  );
});

test('no silent currency mismatch: two currencies are two units', () => {
  assert.equal(
    G.grammarRejection({ type: 'line', seriesUnits: ['USD', 'EUR'], series: series(5) }),
    'incompatible_units',
  );
});

test('no cumulative and period-flow measures on one series', () => {
  assert.equal(
    G.grammarRejection({ type: 'line', measureKinds: ['cumulative', 'flow'], series: series(5) }),
    'mixed_cumulative_and_flow',
  );
});

test('no misleading time axis: duplicate or out-of-order dates are rejected', () => {
  const dup = [
    { x: '2026-10-01', y: 1 },
    { x: '2026-10-01', y: 2 },
  ];
  const back = [
    { x: '2026-10-02', y: 1 },
    { x: '2026-10-01', y: 2 },
  ];
  assert.equal(G.grammarRejection({ type: 'line', series: dup }), 'misaligned_time_axis');
  assert.equal(G.grammarRejection({ type: 'line', series: back }), 'misaligned_time_axis');
});

test('no non-finite values reach a chart', () => {
  assert.equal(
    G.grammarRejection({
      type: 'bars',
      rows: [
        { label: 'a', value: 1 },
        { label: 'b', value: 'n/a' },
      ],
    }),
    'non_finite_values',
  );
  assert.equal(
    G.grammarRejection({
      type: 'scatter',
      series: [
        { x: 1, y: 2 },
        { x: 2, y: Infinity },
      ],
    }),
    'too_few_observations',
  );
});

test('no unexplained zero: an absent month stays missing, not zero', () => {
  const shape = G.inspectShape({
    type: 'line',
    series: [
      { x: '2026-10-01', y: 1 },
      { x: '2026-10-02', y: null },
    ],
  });
  assert.equal(shape.missing, 1);
  assert.equal(shape.nonFinite, 0);
});

/* ── layout ─────────────────────────────────────────────────────────────── */

function kitchenSink() {
  return compose('How has Palantir government contracting changed?', [
    visual('h', { type: 'line', title: 'Obligations', unit: 'USD', series: series(10) }),
    visual('a', {
      type: 'bars',
      title: 'By agency',
      unit: 'USD',
      rows: [
        { label: 'A', value: 3 },
        { label: 'B', value: 2 },
      ],
    }),
    visual('t', {
      type: 'table',
      title: 'Awards',
      columns: [{ key: 'a', label: 'A' }],
      rows: [{ a: 1 }],
    }),
    { id: 'team', type: 'research_team' },
    { id: 'gaps', type: 'gaps' },
  ]);
}

test('the Desk Summary is first and the spec validates', () => {
  const s = kitchenSink();
  assert.equal(s.cards[0].type, 'desk_summary');
  assert.equal(s.version, 'sonar-dashboard-6.7');
  assert.deepEqual(C.validateDashboardSpec(s), { ok: true, errors: [] });
});

test('no duplicate ids, no unsupported types, valid spans, no gaps in any row', () => {
  const s = kitchenSink();
  assert.equal(new Set(ids(s)).size, s.cards.length);
  for (const c of s.cards) {
    assert.ok(K.isRegisteredType(c.type));
    assert.ok(Number.isInteger(c.span.wide) && c.span.wide >= 1 && c.span.wide <= 12);
    assert.ok(Number.isInteger(c.span.mid) && c.span.mid >= 1 && c.span.mid <= 6);
  }
  const rows = new Map();
  /* Jan 2 2027: cards in one stack are one column of their row. */
  const stacks = new Set();
  for (const c of s.cards) {
    if (c.stack && stacks.has(c.stack)) continue;
    if (c.stack) stacks.add(c.stack);
    rows.set(c.row, (rows.get(c.row) || 0) + c.span.wide);
  }
  for (const [, sum] of rows) assert.equal(sum, 12);
});

test('identical inputs give an identical layout', () => {
  assert.deepEqual(kitchenSink(), kitchenSink());
});

test('reading order: summary, metrics, visuals, evidence, methodology, sources', () => {
  const order = kitchenSink().cards.map((c) => c.type);
  const pos = (t) => order.indexOf(t);
  assert.ok(pos('desk_summary') < pos('kpi_strip'));
  assert.ok(pos('kpi_strip') < order.indexOf('visual'));
  assert.ok(order.lastIndexOf('visual') < pos('findings'));
  assert.ok(pos('findings') < pos('methodology'));
  assert.ok(pos('methodology') < pos('sources'));
});

/* Jan 1 2027: every page has its figures in a part of their own (dashboard/skeleton.js). */
test('the figures stand in their own row before the lead visual', () => {
  const s = C.composeDashboard({
    question: 'Is NVIDIA technically oversold?',
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      { id: 'kpis', type: 'kpi_strip', tiles: 2 },
      visual('p', { type: 'line', title: 'NVIDIA daily close', unit: 'USD', series: series(20) }),
    ],
  });
  const k = s.cards.find((c) => c.id === 'kpis');
  const p = s.cards.find((c) => c.id === 'p');
  assert.ok(k.row < p.row);
  assert.equal(k.span.wide, 12);
  assert.equal(p.span.wide, 12);
  assert.deepEqual([k.region, p.region], ['metrics', 'primary']);
});

test('the visual card budget follows research depth', () => {
  const many = Array.from({ length: 8 }, (_, i) =>
    visual(`v${i}`, {
      type: 'line',
      title: `Series ${i}`,
      metric: `m${i}`,
      unit: 'USD',
      series: series(6),
    }),
  );
  const std = compose('How has revenue changed over time?', many);
  const deep = compose('How has revenue changed over time?', many, { depth: 'deep' });
  assert.equal(std.cards.filter((c) => c.type === 'visual').length, C.VISUAL_BUDGET.standard);
  assert.equal(deep.cards.filter((c) => c.type === 'visual').length, C.VISUAL_BUDGET.deep);
  assert.ok(std.rejected.some((r) => r.reason === 'below_budget_cutoff'));
});

test('the same relationship twice is redundant', () => {
  const s = compose('How has revenue changed over time?', [
    visual('a', {
      type: 'line',
      title: 'Revenue',
      metric: 'revenue',
      unit: 'USD',
      series: series(6),
    }),
    visual('b', {
      type: 'area',
      title: 'Revenue',
      metric: 'revenue',
      unit: 'USD',
      series: series(6),
    }),
  ]);
  assert.equal(rejectedCode(s, 'b'), 'redundant');
});

test('a ranking snapshot with the same rows as a selected ranking chart is redundant', () => {
  const rows = [
    { label: 'A', value: 3 },
    { label: 'B', value: 2 },
  ];
  const s = compose('Who is lobbying hardest on AI regulation?', [
    { id: 'snapshot', type: 'ranking_snapshot', sourceVisId: 'r' },
    visual('r', { type: 'leaderboard', title: 'Spend', unit: 'USD', rows }),
  ]);
  assert.equal(rejectedCode(s, 'snapshot'), 'redundant');
});

/* ── rendering safety ───────────────────────────────────────────────────── */

test('an invalid spec fails validation and the board falls back', () => {
  const s = kitchenSink();
  assert.equal(C.validateDashboardSpec({ ...s, version: 'x' }).ok, false);
  assert.equal(C.validateDashboardSpec({ ...s, cards: [...s.cards].reverse() }).ok, false);
  assert.equal(C.validateDashboardSpec({ ...s, cards: [...s.cards, s.cards[1]] }).ok, false);
  assert.equal(
    C.validateDashboardSpec({
      ...s,
      cards: s.cards.map((c, i) => (i === 1 ? { ...c, type: 'jsx_from_model' } : c)),
    }).ok,
    false,
  );
  assert.equal(
    C.validateDashboardSpec({
      ...s,
      cards: s.cards.map((c, i) => (i === 1 ? { ...c, span: { wide: 13, mid: 6 } } : c)),
    }).ok,
    false,
  );
  const board = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(board, /const useComposed = Boolean\(dashSpec && dashCheck\?\.ok\);/);
  assert.match(board, /: withRegions\(legacyCells\);/);
});

test('a failed card does not crash the answer; partial data is labelled', () => {
  const board = read('src/components/sonar/research/ResearchBoard.jsx');
  /* Jan 2 2027: the shared grid wraps each card. */
  assert.match(board, /Wrap=\{SonarCardBoundary\}/);
  assert.match(
    read('src/components/sonar/AnswerGrid.jsx'),
    /<Wrap cardId=\{c\.id\} title=\{c\.title\}>/,
  );
  const s = compose('How has revenue changed over time?', [
    visual(
      'r',
      { type: 'line', title: 'Revenue', unit: 'USD', series: series(6) },
      { state: 'partial' },
    ),
  ]);
  assert.equal(s.cards.find((c) => c.id === 'r').missing, 'partial');
});

test('the composer never adds data: every card is a candidate, provenance is carried', () => {
  const cands = [
    ...base,
    visual(
      'r',
      { type: 'line', title: 'Revenue', unit: 'USD', series: series(6) },
      { sources: ['SEC EDGAR'], evidenceIds: ['e1'] },
    ),
  ];
  const s = C.composeDashboard({ question: 'How has revenue changed?', candidates: cands });
  const known = new Set(cands.map((c) => c.id));
  for (const c of s.cards) assert.ok(known.has(c.id));
  assert.deepEqual(s.cards.find((c) => c.id === 'r').provenance, {
    sources: ['SEC EDGAR'],
    evidenceIds: ['e1'],
  });
  assert.ok(
    !JSON.stringify(s).includes('"series"'),
    'the spec references data, it does not copy it',
  );
});

/* ── performance and cost ───────────────────────────────────────────────── */

test('composition makes no network or model call and stays small', () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => {
    calls += 1;
    throw new Error('no fetch in composition');
  };
  try {
    const s = kitchenSink();
    assert.ok(JSON.stringify(s).length < 20000);
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(calls, 0);
  for (const f of ['compose.js', 'grammar.js', 'tasks.js', 'cards.js'])
    assert.doesNotMatch(
      read(`src/lib/sonar/dashboard/${f}`),
      /fetch\(|anthropic|messages\.create/i,
    );
});

test('the inspector is development-only and the fixtures page is gated', () => {
  assert.match(
    read('src/components/sonar/dashboard/SonarCompositionInspector.jsx'),
    /process\.env\.NODE_ENV !== 'production'/,
  );
  assert.match(
    read('src/app/dev/sonar-dashboards/page.js'),
    /NODE_ENV === 'production' && process\.env\.SONAR_DEV_FIXTURES !== '1'\) notFound\(\)/,
  );
  for (const f of [
    'src/components/sonar/research/ResearchBoard.jsx',
    'src/lib/sonar/dashboard/compose.js',
  ])
    assert.doesNotMatch(read(f), /dashboard\/fixtures/);
});

/* ── design system ──────────────────────────────────────────────────────── */

test('Sonar cards are opaque and the rhythm is compact', () => {
  const tokens = read('src/components/sonar/sonar-tokens.css');
  assert.match(tokens, /--sonar-surface: var\(--card-bg\);/);
  /* Dec 1 2026: the gap reads the one research card gap (10px). */
  assert.match(tokens, /--sonar-research-card-gap: 10px;/);
  assert.match(tokens, /--sonar-gap: var\(--sonar-research-card-gap\);/);
  const board = read('src/components/sonar/research/research-board.css');
  assert.doesNotMatch(board, /--srb-panel: color-mix\(in srgb, black 34%, transparent\)/);
  assert.match(board, /gap: var\(--sonar-research-card-gap, 10px\);/);
  const frame = read('src/components/sonar/sonar-answer-frame.css');
  assert.match(frame, /--san-panel: var\(--snr-panel, var\(--sonar-surface\)\);/);
  assert.match(
    read('src/components/sonar/valuation/valuation.css'),
    /background: var\(--sonar-surface, var\(--surface-card\)\);/,
  );
});

/* ── the eight acceptance scenarios, through the real planner ───────────── */

function msftModel(question = "What is Microsoft's intrinsic value?", ticker = 'MSFT') {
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
        /* Illustrative fiscal-year capex windows (fixture), oldest last as history.js emits. */
        { period: 'FY2026', capexPct: 0.227, daPct: 0.121 },
        { period: 'FY2025', capexPct: 0.19, daPct: 0.105 },
        { period: 'FY2024', capexPct: 0.142, daPct: 0.093 },
        { period: 'FY2023', capexPct: 0.13, daPct: 0.09 },
      ],
    },
    market: { beta: 0.9, riskFree: 0.042 },
    meta: {
      currency: 'USD',
      industry: 'Software - Infrastructure',
      sector: 'Technology',
      ticker,
    },
    subject: { industry: 'Software - Infrastructure' },
    question,
  });
}

/** The board's candidate list for a finished run (ResearchBoard's composedPool, minus nodes). */
function boardCandidates(state) {
  const plan = planPresentation(state.analysis.visualizations, {
    intent: state.analysis.intent,
    findings: state.report.keyFindings,
    depth: state.plan.spec.depth,
    spec: state.plan.spec,
  });
  return [
    { id: 'exec', type: 'desk_summary' },
    state.panels?.valuation ? { id: 'vsnapshot', type: 'valuation_snapshot' } : null,
    { id: 'kpis', type: 'kpi_strip', tiles: state.analysis.metrics.length + 1 },
    { id: 'findings', type: 'findings' },
    { id: 'team', type: 'research_team' },
    /* Nov 29 refinement: the same valuation candidates the board offers (one per 6.6
       workbench part with a DCF result, else the single valuation card). */
    ...VP.valuationCandidates(state.panels?.valuation || null),
    /* Nov 29 refinement: the board's technical card, when the run carries a validated
       technical section. */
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
    plan.unavailable.length ? { id: 'unavailable', type: 'unavailable' } : null,
    { id: 'limits', type: 'methodology' },
  ].filter(Boolean);
}

const SCENARIOS = Object.fromEntries(
  Fx.DASHBOARD_FIXTURES.map((f) => {
    const state = f.build(
      f.needsValuation ? msftModel(f.valuationQuestion, f.valuationTicker) : null,
    );
    const spec = C.composeDashboard({
      question: state.run.researchQuestion,
      intent: state.analysis.intent,
      spec: state.plan.spec,
      depth: 'standard',
      candidates: boardCandidates(state),
    });
    return [f.key, spec];
  }),
);
const visualIds = (k) => SCENARIOS[k].cards.filter((c) => c.type === 'visual').map((c) => c.id);

test('every scenario produces a valid spec with the Desk Summary first', () => {
  assert.equal(Object.keys(SCENARIOS).length, Fx.DASHBOARD_FIXTURES.length);
  for (const [k, s] of Object.entries(SCENARIOS)) {
    assert.deepEqual(C.validateDashboardSpec(s), { ok: true, errors: [] }, k);
    assert.equal(s.cards[0].type, 'desk_summary', k);
  }
});

test('the scenarios resolve to different research themes', () => {
  const themes = Object.fromEntries(
    Object.entries(SCENARIOS).map(([k, s]) => [k, s.researchIntent]),
  );
  assert.deepEqual(themes, {
    'gov-coverage-states': 'government',
    'corr-semis': 'correlation',
    'live-semis-screen': 'screen',
    'semis-screen': 'screen',
    'nvda-technical': 'technical',
    'msft-dcf': 'valuation',
    'msft-dcf-memo': 'valuation',
    'msft-dcf-standard': 'valuation',
    'amzn-sensitivity': 'valuation',
    'pltr-government': 'government',
    'ai-lobbying': 'lobbying',
    'aapl-ownership': 'ownership',
    'rates-dollar': 'macro',
    'tsla-insiders': 'event',
    'eth-network': 'event',
    'nvda-succession': 'leadership',
    'aapl-supply-chain': 'risk',
    'geo-exposure': 'risk',
    'megacap-compare': 'comparison',
  });
});

test('A. NVIDIA technical: price, volume and RSI card, relative performance; no holders', () => {
  const s = SCENARIOS['nvda-technical'];
  /* Nov 29 refinement: the run carries a validated technical section (bars with Ezana's
     computed RSI), so the technical card is the one price history and its RSI pane replaces
     the separate RSI line; the bare candlestick of the same bars is redundant. */
  assert.deepEqual(visualIds('nvda-technical').sort(), ['chart:nvda_rel', 'chart:technical']);
  assert.equal(rejectedCode(s, 'chart:nvda_ohlc'), 'redundant');
  assert.equal(rejectedCode(s, 'chart:nvda_rsi'), 'redundant');
  /* The close-only line shows the same price history as the candlestick: one is enough. */
  assert.equal(rejectedCode(s, 'chart:nvda_price'), 'redundant');
  assert.ok(!s.cards.some((c) => c.type.startsWith('valuation')));
  assert.ok(
    s.rejected.some(
      (r) => r.id === 'chart:nvda_candles' && r.reason === 'candlestick_without_ohlc',
    ) || !visualIds('nvda-technical').includes('chart:nvda_candles'),
  );
  /* Holders answer an ownership question, not a technical one: rejected by the composer or
     cut earlier by the research depth's chart cap, never drawn. */
  assert.ok(!visualIds('nvda-technical').includes('chart:nvda_holders'));
});

test('B. Microsoft DCF: the valuation primitives lead, model detail collapsed, no price chart', () => {
  const s = SCENARIOS['msft-dcf'];
  const order = s.cards.map((c) => c.id);
  /* Nov 29 universal repair: the approved layout's primitives, visible; the tables behind
     them collapsed as model detail. */
  assert.ok(!s.cards.some((c) => c.type === 'valuation_model'), 'no second, whole valuation card');
  for (const id of [
    'valuation-cashflow',
    'valuation-editor',
    'valuation-sensitivity',
    'valuation-scenario_tiles',
    'valuation-bridge',
    'valuation-terminal',
  ])
    assert.ok(order.includes(id) && !s.cards.find((c) => c.id === id).supporting, id);
  for (const id of ['valuation-forecast', 'valuation-scenarios', 'valuation-assumptions'])
    assert.equal(s.cards.find((c) => c.id === id)?.supporting, true, id);
  assert.ok(order.indexOf('valuation-cashflow') < order.indexOf('chart:msft_fcf'));
  assert.equal(rejectedCode(s, 'vsnapshot'), 'duplicate_valuation_summary');
  assert.ok(!order.includes('chart:msft_price'));
});

test('D. Palantir: contract history and agency ranking, no invalid share donut', () => {
  const v = visualIds('pltr-government');
  assert.ok(v.includes('chart:pltr_hist') && v.includes('chart:pltr_agency'));
  assert.ok(!v.includes('chart:pltr_share'));
  /* The award-type split is a mutually exclusive whole that sums to the total. */
  assert.ok(v.includes('chart:pltr_alloc'));
});

test('C. lobbying: ranking, trend and filings; the share price is not part of it', () => {
  const v = visualIds('ai-lobbying');
  assert.ok(
    v.includes('chart:lob_rank') &&
      v.includes('chart:lob_trend') &&
      v.includes('chart:lob_filings'),
  );
  assert.ok(!v.includes('chart:lob_price'));
});

test('E. Apple ownership: holdings over time, largest holders, position changes', () => {
  const v = visualIds('aapl-ownership');
  assert.deepEqual(v.sort(), ['chart:aapl_changes', 'chart:aapl_held', 'chart:aapl_top']);
});

test('H. rates and the dollar: two series in their own units, the combined axis rejected', () => {
  const v = visualIds('rates-dollar');
  assert.ok(v.includes('chart:mac_y2') && v.includes('chart:mac_dxy'));
  assert.ok(v.includes('chart:mac_board'));
  assert.ok(!v.includes('chart:mac_dual'));
});

test('I. succession: no numeric chart beyond the officers table, no probabilities', () => {
  const v = visualIds('nvda-succession');
  assert.deepEqual(v, ['chart:lead_exec']);
});

test('J. comparison: margins, growth and the peer table; the three-point scatter rejected', () => {
  const v = visualIds('megacap-compare');
  assert.ok(
    v.includes('chart:cmp_margin') &&
      v.includes('chart:cmp_growth') &&
      v.includes('chart:cmp_table'),
  );
  assert.ok(!v.includes('chart:cmp_scatter'));
});

test('technical, valuation, lobbying, ownership and macro dashboards differ materially', () => {
  const sets = ['nvda-technical', 'msft-dcf', 'ai-lobbying', 'aapl-ownership', 'rates-dollar'].map(
    (k) =>
      SCENARIOS[k].cards
        .filter(
          (c) => c.family !== 'evidence' && c.type !== 'desk_summary' && c.type !== 'kpi_strip',
        )
        .map((c) => `${c.type}:${c.representation || ''}:${c.id}`)
        .join('|'),
  );
  assert.equal(new Set(sets).size, sets.length);
});

test('the task classifier is deterministic and needs no model', () => {
  const a = T.classifyTasks({ question: 'Is NVIDIA technically oversold?' });
  const b = T.classifyTasks({ question: 'Is NVIDIA technically oversold?' });
  assert.deepEqual(a, b);
  assert.equal(
    T.classifyTasks({ question: 'Who is lobbying hardest on AI regulation?' }).theme,
    'lobbying',
  );
  assert.equal(T.classifyTasks({ question: 'tell me about the weather' }).theme, 'general');
});

test('no model provider was called', () => {
  assert.equal(llmRequests.length, 0);
});

/* ---- Nov 29 2026: the dashboard cards adapted from the five references ---- */
const R = await import('../src/lib/sonar/presentation/registry.js');
const P = await import('../src/lib/sonar/presentation/planner.js');
const TV = await import('../src/lib/sonar/presentation/table-views.js');

const evalVis = (vis) => {
  const payload = P.payloadFromVisualization({ evidenceIds: ['e1'], ...vis });
  return payload ? R.evaluate(payload) : null;
};
const dates = (n) =>
  Array.from({ length: n }, (_, i) =>
    new Date(Date.UTC(2026, 8, 1) + i * 86400000).toISOString().slice(0, 10),
  );

test('I. Tesla insiders: the activity calendar, the opposing flows and the feed', () => {
  assert.deepEqual(visualIds('tsla-insiders').sort(), [
    'chart:tsla_feed',
    'chart:tsla_form4_days',
    'chart:tsla_insider',
  ]);
});

test('each new card type is registered, mapped and has a table view', () => {
  const ids = [
    'price-candlestick',
    'relative-performance',
    'spark-table',
    'mirrored-flow',
    'allocation-bar',
    'activity-calendar',
  ];
  for (const id of ids) {
    const c = R.getComponent(id);
    assert.ok(c, id);
    assert.ok(c.a11y.includes('table-view'), id);
    assert.ok(TV.tableView({ componentId: id, data: {} }), `${id} table view`);
  }
  for (const t of [
    'candlestick',
    'relative_performance',
    'spark_table',
    'mirrored_flow',
    'allocation',
    'calendar',
  ])
    assert.ok(G.representationOf({ type: t }), t);
});

test('candlestick: real OHLC renders, a close-only series or an impossible bar does not', () => {
  const bars = dates(5).map((x, i) => ({
    x,
    open: 10 + i,
    high: 12 + i,
    low: 9 + i,
    close: 11 + i,
  }));
  assert.equal(evalVis({ type: 'candlestick', bars }).ok, true);
  assert.equal(
    evalVis({ type: 'candlestick', series: dates(5).map((x) => ({ x, y: 1 })) }).ok,
    false,
  );
  const bad = bars.map((b, i) => (i === 2 ? { ...b, high: 1 } : b));
  assert.equal(evalVis({ type: 'candlestick', bars: bad }).ok, false);
  assert.equal(G.grammarRejection({ type: 'candlestick', bars }), null);
});

test('relative performance needs a marked subject and shared dates', () => {
  const pts = (d, k) => d.map((x, i) => ({ x, y: k + i }));
  const ok = [
    { key: 'A', label: 'A', role: 'subject', points: pts(dates(10), 100) },
    { key: 'B', label: 'B', role: 'benchmark', points: pts(dates(10), 50) },
  ];
  assert.equal(evalVis({ type: 'relative_performance', series: ok }).ok, true);
  assert.equal(G.grammarRejection({ type: 'relative_performance', series: ok }), null);
  const disjoint = [ok[0], { ...ok[1], points: pts(['2030-01-01', '2030-01-02'], 5) }];
  assert.equal(evalVis({ type: 'relative_performance', series: disjoint }).ok, false);
  assert.equal(
    G.grammarRejection({ type: 'relative_performance', series: disjoint }),
    'misaligned_time_axis',
  );
  const noSubject = ok.map((x) => ({ ...x, role: 'benchmark' }));
  assert.equal(
    G.grammarRejection({ type: 'relative_performance', series: noSubject }),
    'no_subject_series',
  );
  assert.equal(
    G.grammarRejection({ type: 'relative_performance', series: [ok[0]] }),
    'too_few_series',
  );
});

test('spark table: two or more measures on a shared axis; a short row is partial', () => {
  const row = (id, n) => ({ id, label: id, points: dates(n).map((x, i) => ({ x, y: i })) });
  assert.equal(evalVis({ type: 'spark_table', rows: [row('a', 10), row('b', 10)] }).state, 'ready');
  assert.equal(
    evalVis({ type: 'spark_table', rows: [row('a', 10), row('b', 10), row('c', 1)] }).state,
    'partial',
  );
  assert.equal(evalVis({ type: 'spark_table', rows: [row('a', 10)] }).ok, false);
});

test('mirrored flow: magnitudes only', () => {
  const pts = [
    { x: '2026-09', up: 1, down: 2 },
    { x: '2026-10', up: 3, down: 0 },
  ];
  assert.equal(evalVis({ type: 'mirrored_flow', series: pts }).ok, true);
  const neg = [...pts, { x: '2026-11', up: -1, down: 2 }];
  assert.equal(evalVis({ type: 'mirrored_flow', series: neg }).ok, false);
  assert.equal(
    G.grammarRejection({ type: 'mirrored_flow', series: neg }),
    'mirrored_negative_values',
  );
});

test('allocation: an exclusive whole draws as shares; overlapping categories never do', () => {
  const parts = [
    { label: 'a', value: 60 },
    { label: 'b', value: 40 },
  ];
  assert.equal(evalVis({ type: 'allocation', parts, exclusive: true, total: 100 }).state, 'ready');
  assert.equal(evalVis({ type: 'allocation', parts }).state, 'overlapping');
  assert.equal(
    G.grammarRejection({ type: 'allocation', parts }),
    'composition_not_mutually_exclusive',
  );
  assert.equal(
    G.grammarRejection({ type: 'allocation', parts, exclusive: true, total: 150 }),
    'composition_not_a_whole',
  );
});

test('activity calendar: at least two weeks of dated, non-negative counts', () => {
  const days = (n) => dates(n).map((x, i) => ({ x, y: i % 3 }));
  assert.equal(evalVis({ type: 'calendar', days: days(30) }).ok, true);
  assert.equal(evalVis({ type: 'calendar', days: days(7) }).ok, false);
  assert.equal(G.grammarRejection({ type: 'calendar', days: days(7) }), 'too_few_observations');
});

test('the new cards are tokens only: no raw colours in their components or stylesheet', () => {
  const files = [
    'SonarCandlestick.jsx',
    'SonarRelativePerformance.jsx',
    'SonarSparkTable.jsx',
    'SonarMirroredFlow.jsx',
    'SonarAllocationBar.jsx',
    'SonarActivityCalendar.jsx',
    'sonar-dashboard-cards.css',
  ];
  for (const f of files) {
    const src = readFileSync(
      new URL(`../src/components/sonar/charts/${f}`, import.meta.url),
      'utf8',
    );
    assert.ok(!/#[0-9a-f]{3,8}\b/i.test(src.replace(/&#\d+;/g, '')), `${f} has a raw hex colour`);
    assert.ok(!/rgba?\(/i.test(src), `${f} has a raw rgb colour`);
    assert.ok(!/—/.test(src), `${f} has an em dash`);
  }
});

/* ---- Nov 29 2026: the gas, liquidity range, staking, block stream and live feed tiles ---- */
test('J. Ethereum network: gas gauge, staking yield, latest blocks and the transfer feed', () => {
  assert.deepEqual(visualIds('eth-network').sort(), [
    'chart:eth_blocks',
    'chart:eth_feed',
    'chart:eth_gas',
    'chart:eth_stake',
  ]);
});

test('the five tiles are registered with table views', () => {
  for (const id of ['gauge-tile', 'range-tile', 'yield-tile', 'event-stream', 'live-feed']) {
    const c = R.getComponent(id);
    assert.ok(c, id);
    assert.ok(c.a11y.includes('table-view'), id);
    assert.ok(TV.tableView({ componentId: id, data: {} }), `${id} table view`);
  }
  for (const t of ['gauge', 'range', 'yield', 'sequence', 'block_stream', 'feed', 'live_feed'])
    assert.ok(G.representationOf({ type: t }), t);
});

test('gauge: needs a stated scale and a reading inside it', () => {
  assert.equal(evalVis({ type: 'gauge', value: 40, min: 0, max: 100 }).ok, true);
  assert.equal(evalVis({ type: 'gauge', value: 40 }).ok, false);
  assert.equal(evalVis({ type: 'gauge', value: 140, min: 0, max: 100 }).ok, false);
  assert.equal(G.grammarRejection({ type: 'gauge', value: 40 }), 'scale_not_stated');
  assert.equal(
    G.grammarRejection({ type: 'gauge', value: 140, min: 0, max: 100 }),
    'value_outside_scale',
  );
});

test('range: needs a low below the high; out-of-range values are allowed and labelled', () => {
  assert.equal(evalVis({ type: 'range', low: 10, high: 20, value: 25 }).ok, true);
  assert.equal(evalVis({ type: 'range', low: 20, high: 10, value: 15 }).ok, false);
  assert.equal(G.grammarRejection({ type: 'range', value: 15 }), 'scale_not_stated');
});

test('yield: a percentage between 0 and 100, and a non-negative amount', () => {
  assert.equal(evalVis({ type: 'yield', rate: 3.1, amount: 32 }).ok, true);
  assert.equal(evalVis({ type: 'yield', rate: 310 }).ok, false);
  assert.equal(evalVis({ type: 'yield', rate: 3, amount: -1 }).ok, false);
});

test('stream and feed: at least three dated records', () => {
  const items = (n) => dates(n).map((x, i) => ({ id: `r${i}`, x, size: i, title: `t${i}` }));
  assert.equal(evalVis({ type: 'block_stream', items: items(5) }).ok, true);
  assert.equal(evalVis({ type: 'sequence', items: items(2) }).ok, false);
  assert.equal(evalVis({ type: 'live_feed', items: items(5) }).ok, true);
  assert.equal(
    evalVis({ type: 'feed', items: [...items(4), { x: 'not a date', title: 'x' }] }).state,
    'partial',
  );
  assert.equal(G.grammarRejection({ type: 'feed', items: items(2) }), 'too_few_observations');
});

test('the five tiles are tokens only', () => {
  for (const f of [
    'SonarGaugeTile.jsx',
    'SonarRangeTile.jsx',
    'SonarYieldTile.jsx',
    'SonarEventStream.jsx',
    'SonarLiveFeed.jsx',
  ]) {
    const src = readFileSync(
      new URL(`../src/components/sonar/charts/${f}`, import.meta.url),
      'utf8',
    );
    assert.ok(!/#[0-9a-f]{3,8}\b/i.test(src.replace(/['"`]#\d/g, '')), `${f} has a raw hex colour`);
    assert.ok(!/rgba?\(/i.test(src), `${f} has a raw rgb colour`);
    assert.ok(!/—/.test(src), `${f} has an em dash`);
  }
});

/* ── Nov 29 refinements: valuation parts, height-aware bento, technical evidence ───────── */

test('valuation parts: one authoritative model, only the parts the question needs', () => {
  const msft = msftModel();
  const cands = VP.valuationCandidates(msft);
  assert.ok(cands.length >= 6 && cands.every((c) => VP.isValuationPart(c.type)));
  assert.deepEqual(
    VP.valuationCandidates({ conclusion: [] }),
    [{ id: 'valuation', type: 'valuation_model' }],
    'no 6.6 result: the single card',
  );
  const pick = (q, model = msft, depth = 'standard') =>
    C.composeDashboard({
      question: q,
      depth,
      candidates: [{ id: 'exec', type: 'desk_summary' }, ...VP.valuationCandidates(model)],
    });
  const ids = (sp) => sp.cards.map((c) => c.id);
  const dcf = pick("What is Microsoft's intrinsic value?");
  assert.ok(
    !ids(dcf).includes('valuation-drivers') &&
      !ids(dcf).includes('valuation-comps') &&
      !ids(dcf).includes('valuation-context'),
  );
  assert.equal(
    ids(
      pick(
        "What is Microsoft's intrinsic value?",
        { ...msft, peers: { rows: [{ ticker: 'ORCL' }] } },
        'deep',
      ),
    ).includes('valuation-context'),
    true,
    'deep research adds the context card when it has history or peers',
  );
  const amzn = pick(
    "What happens to Amazon's valuation if margins improve?",
    msftModel("What happens to Amazon's valuation if margins improve?", 'AMZN'),
  );
  assert.deepEqual(ids(amzn).slice(1, 4), [
    'valuation-cashflow',
    'valuation-editor',
    'valuation-sensitivity',
  ]);
  assert.ok(ids(amzn).includes('valuation-drivers'), 'a what-if question gets the drivers card');
  const wacc = pick('Change WACC to 10%.', msftModel('Change WACC to 10%.'));
  assert.ok(
    ids(wacc).includes('valuation-drivers'),
    'a follow-up change is explained by the drivers card',
  );
  const tech = pick(
    'Is NVIDIA technically oversold?',
    msftModel('Is NVIDIA technically oversold?'),
  );
  assert.equal(
    tech.cards.some((c) => c.family === 'valuation'),
    false,
  );
  const general = pick('Tell me about Microsoft', msftModel('Tell me about Microsoft'));
  assert.deepEqual(
    ids(general).filter((i) => i.startsWith('valuation')),
    ['valuation-summary', 'valuation-assumptions'],
    'a value never appears without its method',
  );
  for (const sp of [dcf, amzn, wacc, tech, general])
    assert.deepEqual(C.validateDashboardSpec(sp), { ok: true, errors: [] });
});

test('valuation parts share one state: an edit moves every card to the same numbers, facts unchanged', async () => {
  const F = await import('../src/lib/sonar/finmodel/index.js');
  const m = msftModel().modelling;
  const spec = m.dcf.snapshot.spec;
  const before = JSON.stringify(spec.baseline);
  const live = F.recalculate(spec, {
    assumptions: { wacc: { value: 0.1, source: 'user_provided' } },
  });
  const base = live.scenarios.find((x) => x.id === 'base');
  const cell = live.sensitivity.waccTerminalGrowth.cells.flat().find((c) => c.base);
  assert.ok(Math.abs(base.perShare - live.result.perShare) < 1e-9, 'scenarios card = summary card');
  assert.ok(
    Math.abs(cell.value - live.result.perShare) < 1e-9,
    'sensitivity base cell = summary card',
  );
  assert.ok(
    Math.abs(live.attribution.to - live.result.perShare) < 1e-9,
    'drivers card ends at the summary value',
  );
  assert.equal(JSON.stringify(spec.baseline), before);
  /* Every part renders from the shared WorkbenchProvider state (live result first). */
  const wb = read('src/components/sonar/valuation/ModellingWorkbench.jsx');
  for (const pat of [
    'live?.result || m.dcf?.result',
    'live?.scenarios || m.scenarios',
    'live?.sensitivity || m.sensitivity',
    'live?.attribution',
  ])
    assert.ok(wb.includes(pat), pat);
  const card = read('src/components/sonar/dashboard/ValuationPartCard.jsx');
  assert.ok(
    card.includes('<WorkbenchPart') && !/runDcf|recalculate\(|fetch\(/.test(card),
    'parts are views, never a second calculation',
  );
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.equal(
    (rb.match(/<WorkbenchProvider/g) || []).length,
    1,
    'one shared assumption state per answer',
  );
  assert.ok(rb.includes('modelling={valuationModel?.modelling || null}'));
});

/* Jan 2 2027, the owner's layout directive: packRows replaces the bento. A column of short cards is a real stack
   and not two rows of a grid, so a tall neighbour opens no gap between them. */
test('height-aware rows: short cards stack beside a tall one, reading order kept', () => {
  const rows = L.packRows([
    { id: 'tall', span: 8, min: 6, h: 560 },
    { id: 'a', span: 4, min: 4, h: 200 },
    { id: 'b', span: 4, min: 3, h: 220 },
    { id: 'c', span: 7, min: 6, h: 460 },
    { id: 'd', span: 5, min: 4, h: 420 },
  ]);
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.deepEqual(
    rows.map((r) => r.id),
    ['tall', 'a', 'b', 'c', 'd'],
    'reading order',
  );
  assert.ok(by.a.stack && by.a.stack === by.b.stack && by.a.row === by.tall.row);
  assert.equal(by.tall.span + by.a.span, 12);
  assert.equal(by.c.row, by.d.row);
  const [e, f] = L.packRows([
    { id: 'e', span: 6, min: 6, h: 1600 },
    { id: 'f', span: 6, min: 6, h: 300 },
  ]);
  assert.notEqual(e.row, f.row, 'extremes do not share a row');
  const same = rows.map((r) => ({ id: r.id, span: 6, min: 6, h: 300 }));
  assert.deepEqual(L.packRows(same), L.packRows(same));
  const spec = C.composeDashboard({
    question: 'Who is lobbying hardest on AI regulation?',
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      { id: 'findings', type: 'findings' },
      { id: 'team', type: 'research_team' },
      { id: 'limits', type: 'methodology' },
    ],
  });
  assert.deepEqual(C.validateDashboardSpec(spec), { ok: true, errors: [] });
  const stacked = {
    ...spec,
    cards: [
      { ...spec.cards[0] },
      {
        id: 't',
        type: 'findings',
        span: { wide: 8, mid: 6 },
        row: 1,
        minHeight: 0,
        reason: 'x',
      },
      {
        id: 'u',
        type: 'research_team',
        span: { wide: 4, mid: 6 },
        row: 1,
        stack: 's',
        minHeight: 0,
        reason: 'x',
      },
      {
        id: 'v',
        type: 'methodology',
        span: { wide: 4, mid: 6 },
        row: 1,
        stack: 's',
        minHeight: 0,
        reason: 'x',
      },
    ],
  };
  assert.deepEqual(
    C.validateDashboardSpec(stacked),
    { ok: true, errors: [] },
    'a stack is one column of its row',
  );
  /* Dec 1 2026: the bento gap is the one research card gap, 10px. */
  assert.match(read('src/components/sonar/sonar-tokens.css'), /--sonar-research-card-gap: 10px/);
});

test('technical evidence: candles and RSI only from validated bars, never synthesized', () => {
  const good = Fx.DASHBOARD_FIXTURES.find((f) => f.key === 'nvda-technical').build().panels
    .technical;
  const ok = TX.validateTechnicalSection(good);
  assert.ok(ok.ok && ok.ohlc && ok.hasRsi && ok.hasVolume);
  assert.equal(TX.technicalCandidate(good).vis.type, 'candlestick');
  const closes = { ...good, series: good.series.map(({ open, high, low, ...b }) => b) };
  const cl = TX.validateTechnicalSection(closes);
  assert.ok(cl.ok && !cl.ohlc);
  assert.equal(
    TX.technicalCandidate(closes).vis.type,
    'line',
    'closes only: a line, never candles',
  );
  assert.equal(
    TX.validateTechnicalSection({ ...good, series: good.series.slice(0, 10) }).ok,
    false,
  );
  assert.equal(
    TX.validateTechnicalSection({ ...good, series: [...good.series].reverse() }).ok,
    false,
  );
  const badRsi = {
    ...good,
    series: good.series.map((b, i) => (i === 40 ? { ...b, rsi14: 140 } : b)),
  };
  assert.equal(TX.validateTechnicalSection(badRsi).ok, false);
  assert.equal(
    TX.technicalCandidate(null),
    null,
    'no section, no card: the existing price line stays',
  );
  const src = read('src/lib/sonar/dashboard/technical.js');
  assert.equal(
    /rsiReading|technicalSnapshot\(|Math\.(random)/.test(src),
    false,
    'no second indicator engine',
  );
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.ok(rb.includes("dynamic(() => import('@/components/sonar/dashboard/TechnicalCard'))"));
});
