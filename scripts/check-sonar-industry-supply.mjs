/**
 * Sonar industry supply-chain research and its analytical components (Dec 13 2026, extended
 * Dec 14 2026).
 *   npm run test:sonar-industry-supply
 *
 * Regression for "Tell me more about the major bottlenecks the supply industry in fashion is
 * facing", which used to match no scenario and return no source and no chart, plus the
 * reusable components the reference design added (key metrics, ranked concentration, risk
 * matrix, comparative change, indicator chart, input trend, relationship flow, company
 * exposure, what to monitor, analysis). Every provider here is a fixture (no network, no
 * model). A live run is a separate, authorised smoke test.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = await import('@/lib/sonar/adaptive/router.js');
const I = await import('@/lib/sonar/adaptive/industry-supply.js');
const O = await import('@/lib/sonar/adaptive/orchestrator.js');
const L = await import('@/lib/sonar/adaptive/layout-planner.js');
const C = await import('@/lib/sonar/adaptive/component-registry.js');
const M = await import('@/lib/sonar/adaptive/industry-math.js');

const NOW = new Date('2026-12-13T15:00:00Z');
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const TRIGGER =
  'Tell me more about the major bottlenecks the supply industry in fashion is facing.';

/* ── routing ─────────────────────────────────────────────────────────────────────────── */

const ROUTES = [
  [TRIGGER, 'fashion', 'bottlenecks'],
  [
    'tell me more about the major bottlenecks the supply industry in fashion is facing',
    'fashion',
    'bottlenecks',
  ],
  [
    'What are the biggest supply chain bottlenecks in the apparel industry right now?',
    'fashion',
    'bottlenecks',
  ],
  [
    'What are the major bottlenecks in the semiconductor industry?',
    'semiconductors',
    'bottlenecks',
  ],
  [
    'What are the biggest bottlenecks in the semiconductor industry?',
    'semiconductors',
    'bottlenecks',
  ],
  ['What is limiting global electric vehicle production?', 'automotive', 'bottlenecks'],
  ['What is limiting aerospace manufacturing capacity?', 'aerospace', 'bottlenecks'],
  ['Why are aerospace manufacturing lead times increasing?', 'aerospace', 'bottlenecks'],
  [
    'What supply chain risks are pharmaceutical companies facing?',
    'pharmaceuticals',
    'bottlenecks',
  ],
  [
    'What supply chain constraints are pharmaceutical companies facing?',
    'pharmaceuticals',
    'bottlenecks',
  ],
  [
    'How dependent is the electric vehicle industry on Chinese battery materials?',
    'automotive',
    'dependence',
  ],
  ['How dependent is the apparel industry on China?', 'fashion', 'dependence'],
  [
    'What are the major operational risks facing the global coffee industry?',
    'agriculture',
    'bottlenecks',
  ],
  ['Which industries are most exposed to rising freight costs?', 'cross', 'cost_exposure'],
  [
    'How could rising copper prices affect industrial manufacturers?',
    'industrials',
    'input_margin',
  ],
  [
    'Which fashion companies are best positioned to manage sourcing disruptions?',
    'fashion',
    'positioning',
  ],
  [
    'Which fashion retailers are most exposed to rising transportation costs?',
    'fashion',
    'cost_exposure',
  ],
  ['How could higher cotton prices affect fashion retail margins?', 'fashion', 'input_margin'],
];

for (const [q, industry, intent] of ROUTES)
  test(`routes to industry research: ${q}`, () => {
    const plan = R.planAdaptive(q, { now: NOW });
    assert.equal(plan.primaryScenario, 'C10');
    assert.equal(plan.executable, true, plan.audit.missing.join('; '));
    assert.equal(plan.industry?.industry, industry);
    assert.equal(plan.industry?.intent, intent);
  });

test('the planner picks inputs from the question: a named commodity leads', () => {
  assert.equal(I.inputsFor('agriculture', 'global coffee industry')[0].name, 'Coffee, Arabica');
  assert.equal(I.inputsFor('industrials', 'rising copper prices')[0].name, 'Copper');
  assert.equal(I.inputsFor('fashion', 'fashion bottlenecks')[0].name, 'Cotton, A Index');
  assert.equal(I.inputsFor('cross', 'rising freight costs')[0].name, 'Crude oil, Brent');
  assert.deepEqual(I.inputsFor('pharmaceuticals', 'drug shortages'), []);
});

test('value chains differ by industry (no universal five stages)', () => {
  const st = (k) => I.INDUSTRY_BY_KEY[k].stages.map((s) => s.label);
  assert.deepEqual(st('semiconductors'), [
    'Design',
    'Equipment and materials',
    'Fabrication',
    'Packaging and testing',
    'End markets',
  ]);
  assert.deepEqual(st('energy'), [
    'Exploration',
    'Production',
    'Transportation',
    'Refining',
    'Distribution',
  ]);
  assert.equal(st('pharmaceuticals')[0], 'Research and development');
  assert.deepEqual(I.INDUSTRY_BY_KEY.cross.stages, []);
});

test('unrelated questions do not get industry research or supply components', () => {
  for (const q of [
    'What is NVIDIA’s RSI?',
    'How is Brazil’s economy doing?',
    'Who will replace Jensen Huang?',
    'What is the difference between nominal and real interest rates?',
    'What are the largest economies in the world?',
    'Is the fashion week in Paris worth attending?',
  ])
    assert.equal(R.planAdaptive(q, { now: NOW }).industry, null, q);
});

test('a named company keeps its own route', () => {
  assert.equal(
    I.industryIntent('What supply chain bottlenecks does Nike face?', { hasCompany: true }),
    null,
  );
});

/* ── arithmetic (industry-math.js) ───────────────────────────────────────────────────── */

const monthly = (from, values) => {
  let [y, m] = from.split('-').map(Number);
  return values.map((v) => {
    const p = { period: `${y}-${String(m).padStart(2, '0')}`, value: v };
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    return p;
  });
};

test('year on year and month on month are matched by month, never by position', () => {
  const pts = monthly(
    '2025-01',
    [...Array(23).keys()].map((i) => 100 + i),
  );
  assert.equal(I.yearOnYear(pts).prior.period, '2025-11');
  assert.equal(I.yearOnYear(pts.filter((p) => p.period !== '2025-11')).changePct, null);
  assert.equal(I.monthOnMonth(pts).prior.period, '2026-10');
  assert.equal(I.monthOnMonth(pts.filter((p) => p.period !== '2026-10')).change, null);
});

test('rebasing keeps gaps as gaps', () => {
  const a = {
    name: 'A',
    points: monthly(
      '2024-01',
      [...Array(14).keys()].map((i) => 2 + i * 0.1),
    ),
  };
  const b = {
    name: 'B',
    points: monthly(
      '2024-01',
      [...Array(14).keys()].map((i) => 50 + i),
    ).filter((_, i) => i !== 0 && i !== 5),
  };
  const r = I.rebaseMonthly([a, b]);
  assert.equal(r.base, '2024-02');
  assert.equal(r.series[1].values[4], null);
});

test('concentration needs the source total; HHI needs the whole distribution', () => {
  const rows = [
    { value: 7.18 },
    { value: 5.23 },
    { value: 5.14 },
    { value: 2.69 },
    { value: 2.24 },
  ];
  assert.equal(I.concentration(rows, null).shares, null, 'no total, no shares');
  const partial = I.concentration(rows, 40);
  assert.equal(partial.top3, Number((((7.18 + 5.23 + 5.14) / 40) * 100).toFixed(1)));
  assert.equal(partial.hhi, null);
  assert.match(partial.reason, /do not cover the whole total/);
  const whole = I.concentration([{ value: 50 }, { value: 30 }, { value: 20 }], 100);
  assert.equal(whole.hhi, 2500 + 900 + 400);
  assert.equal(I.concentration(rows, 10).shares, null, 'a total smaller than its parts');
});

test('64% to 76% is +12 percentage points, and +18.75% relative', () => {
  const c = I.compareChange(64, 76, '%');
  assert.equal(c.pp, 12);
  assert.equal(c.pct, 18.75);
  assert.equal(I.compareChange(5.14, 5.23, 'USD billions').pp, null);
});

test('tone follows what the measure means, not its sign', () => {
  assert.equal(I.toneOf('up', 'up'), 'adverse');
  assert.equal(I.toneOf('down', 'up'), 'favorable');
  assert.equal(I.toneOf('up', 'down'), 'favorable', 'more capacity is good');
  assert.equal(I.toneOf('up', null), 'neutral');
  assert.equal(I.toneOf('flat', 'up'), 'neutral');
});

test('window stats: latest, high, low over the range', () => {
  const s = M.windowStats(monthly('2025-01', [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8]), 12);
  assert.deepEqual([s.high.value, s.low.value, s.last.value], [9, 1, 8]);
});

test('margin model: deterministic arithmetic on the stated assumptions', () => {
  const m = I.marginModel(I.MARGIN_DEFAULTS);
  assert.equal(m.addedCost, 2.3);
  assert.equal(m.after, 47.7);
  const t = I.marginModel({ ...I.MARGIN_DEFAULTS, tariffChange: 10, passThrough: 50 });
  assert.equal(t.addedCost, 5.3);
  assert.equal(t.recovered, 2.65);
});

/* ── layout planner rows ─────────────────────────────────────────────────────────────── */

const RULES = [
  { types: ['ranked_bars', 'risk_matrix'], weights: [54, 46] },
  { types: ['input_trend', 'risk_matrix'], weights: [56, 44] },
  { types: ['change_compare', 'indicator_chart', 'input_trend'], weights: [1, 1, 1] },
  { types: ['company_exposure', 'monitor_list'], weights: [67, 33] },
];
test('rows: the reference layout when every component is present', () => {
  const { order, rows } = L.planRows(
    [
      'lead',
      'key_metrics',
      'ranked_bars',
      'input_trend',
      'risk_matrix',
      'change_compare',
      'indicator_chart',
      'relationship_flow',
      'company_exposure',
      'monitor_list',
      'sources',
    ],
    RULES,
  );
  assert.deepEqual(order, [
    'lead',
    'key_metrics',
    'ranked_bars',
    'risk_matrix',
    'change_compare',
    'indicator_chart',
    'input_trend',
    'relationship_flow',
    'company_exposure',
    'monitor_list',
    'sources',
  ]);
  assert.deepEqual([rows.ranked_bars.w, rows.risk_matrix.w], [54, 46]);
  assert.equal(rows.input_trend.of, 3);
  assert.deepEqual([rows.company_exposure.w, rows.monitor_list.w], [67, 33]);
  assert.equal(rows.relationship_flow, undefined, 'full width');
});
test('rows adapt: without a ranking the input trend pairs with the assessment', () => {
  const { order, rows } = L.planRows(
    ['lead', 'input_trend', 'risk_matrix', 'indicator_chart', 'monitor_list'],
    RULES,
  );
  assert.deepEqual(order, [
    'lead',
    'input_trend',
    'risk_matrix',
    'indicator_chart',
    'monitor_list',
  ]);
  assert.equal(rows.input_trend.row, rows.risk_matrix.row);
  assert.equal(rows.indicator_chart, undefined, 'a lone component is full width');
});

/* ── the research reply ──────────────────────────────────────────────────────────────── */

const WEB = [
  {
    url: 'https://www.usfashionindustry.org/research/benchmarking-2026',
    title: 'Benchmarking study (fixture)',
  },
  { url: 'https://wits.worldbank.org/trade/apparel-62', title: 'WITS HS 62 imports (fixture)' },
  { url: 'https://www.newyorkfed.org/research/policy/gscpi', title: 'GSCPI (fixture)' },
  {
    url: 'https://www.sec.gov/Archives/edgar/data/320187/nike-10k.htm',
    title: 'NIKE 10-K (fixture)',
  },
];
const STAGES = I.INDUSTRY_BY_KEY.fashion.stages.map((s) => s.key);
const REPLY = {
  headline: 'Fixture headline: fashion sourcing is costlier and more fragmented',
  answer: 'Fixture answer standing in for the live research.',
  takeaway: 'Fixture takeaway.',
  valueChain: [],
  bottlenecks: [
    {
      id: 'trade-policy',
      constraint: 'Trade policy and tariffs',
      stage: 'logistics',
      severity: 'Very high',
      trend: 'Rising',
      regions: ['China', 'Vietnam'],
      evidence: 'Fixture evidence.',
      why: 'Fixture why.',
      transmission: 'Fixture transmission.',
      sourceUrls: [WEB[0].url],
    },
    {
      id: 'supplier-concentration',
      constraint: 'Supplier concentration',
      stage: 'manufacturing',
      severity: '87%',
      trend: 'Sideways',
      regions: ['Bangladesh'],
      evidence: 'Fixture.',
      transmission: 'Fixture.',
      sourceUrls: [WEB[1].url],
    },
    {
      id: 'labor',
      constraint: 'Labor availability',
      stage: 'nowhere',
      severity: 'Region dependent',
      trend: 'Stable',
      evidence: 'Fixture.',
      transmission: 'Fixture.',
      sourceUrls: ['https://made-up.example.com/x'],
    },
  ],
  ranking: {
    title: 'US non-knitted apparel imports by supplier',
    measure: 'US general imports, customs value',
    classification: 'HS chapter 62 (non-knitted apparel)',
    period: '2025',
    unit: 'USD billions',
    rows: [
      { label: 'Vietnam', value: 7.18 },
      { label: 'Bangladesh', value: 5.23 },
      { label: 'China', value: 5.14 },
      { label: 'India', value: 2.69 },
      { label: 'Indonesia', value: 2.24 },
    ],
    total: 10,
    sourceUrl: WEB[1].url,
  },
  comparisons: [
    {
      title: 'Nearshoring adoption',
      measure: 'Share of surveyed companies sourcing from CAFTA-DR',
      basis: 'survey share',
      unit: '%',
      previous: { period: '2025', value: 64 },
      latest: { period: '2026', value: 76 },
      sourceUrl: WEB[0].url,
    },
    {
      title: 'Invented',
      measure: 'x',
      basis: 'other',
      unit: '%',
      previous: { period: '2025', value: 1 },
      latest: { period: '2026', value: 2 },
      sourceUrl: 'https://made-up.example.com/y',
    },
  ],
  indicator: {
    name: 'Global supply chain pressure',
    unit: 'standard deviations',
    note: 'From its historical average; not apparel-specific.',
    selected: true,
    observations: [
      { period: 'Nov 2025', value: -0.15 },
      { period: 'Oct 2026', value: 1.24 },
      { period: 'Nov 2026', value: 1.08 },
    ],
    baseline: 0,
    sourceUrl: WEB[2].url,
  },
  figures: [
    {
      label: 'Brands citing trade policy',
      value: '92%',
      period: '2026 survey',
      sourceUrl: WEB[0].url,
    },
    { label: 'Sourcing markets', value: '49', period: '2026 survey', sourceUrl: WEB[0].url },
    {
      label: 'Invented figure',
      value: '45%',
      period: '2026',
      sourceUrl: 'https://made-up.example.com/z',
    },
  ],
  findings: [
    {
      label: 'Sourcing',
      title: 'Fixture finding',
      text: 'Fixture text.',
      stage: 'manufacturing',
      bottlenecks: ['supplier-concentration', 'ghost'],
      regions: ['Vietnam'],
      sourceUrls: [WEB[1].url],
    },
  ],
  analysis: [
    {
      kind: 'relationship',
      heading: 'How tariffs and concentration interact',
      text: 'Fixture.',
      sourceUrls: [WEB[0].url],
    },
    { kind: 'counter', heading: 'Freight has eased', text: 'Fixture.', sourceUrls: [] },
  ],
  companies: [
    {
      name: 'NIKE, Inc.',
      ticker: 'nke',
      exchange: 'NYSE',
      channel: 'Fixture channel.',
      basis: 'disclosed',
      stages: ['manufacturing'],
      bottlenecks: ['trade-policy'],
      detail: 'Fixture detail.',
      sourceUrls: [WEB[3].url],
    },
    {
      name: 'H & M Hennes & Mauritz',
      ticker: 'HM B',
      exchange: 'STO',
      channel: 'Fixture.',
      basis: 'disclosed',
      stages: [],
      bottlenecks: [],
      sourceUrls: [],
    },
  ],
  watch: [
    { name: 'Tariff rulings', source: 'USTR, Federal Register', why: 'Could change landed costs.' },
    'Freight rates',
  ],
  followups: [],
};

test('reply validator keeps only what retrieved sources support', () => {
  const v = I.validateIndustryReply(JSON.stringify(REPLY), WEB, STAGES);
  assert.equal(v.sourced, true);
  const [tp, sc, labor] = v.bottlenecks;
  assert.deepEqual(tp.regions, ['CHN', 'VNM'], 'countries become ids');
  assert.equal(sc.severity, 'Insufficient evidence', 'a percentage is not a severity');
  assert.equal(sc.trend, 'Unclear');
  assert.equal(labor.severity, 'Region dependent');
  assert.equal(labor.stage, null);
  assert.equal(labor.interpretation, true, 'an invented URL is dropped');
  assert.equal(v.ranking.rows[0].id, 'VNM');
  assert.equal(v.ranking.total, null, 'a total below the rows is dropped');
  assert.equal(v.comparisons.length, 1);
  assert.equal(v.indicator.observations.length, 3);
  assert.deepEqual(
    v.figures.map((f) => f.label),
    ['Brands citing trade policy', 'Sourcing markets'],
  );
  assert.deepEqual(v.findings[0].bottlenecks, ['supplier-concentration'], 'unknown ids dropped');
  assert.equal(v.companies[0].ticker, 'NKE');
  assert.equal(v.companies[1].ticker, 'HM B');
  assert.equal(v.companies[1].basis, 'inferred', 'disclosed needs a source');
  assert.equal(v.watch[1].name, 'Freight rates');
});

test('a ranking needs one source, a unit, a classification and three rows', () => {
  const bad = (patch) =>
    I.validateIndustryReply(
      JSON.stringify({ ...REPLY, ranking: { ...REPLY.ranking, ...patch } }),
      WEB,
      STAGES,
    ).ranking;
  assert.equal(bad({ classification: '' }), null);
  assert.equal(bad({ unit: '' }), null);
  assert.equal(bad({ rows: REPLY.ranking.rows.slice(0, 2) }), null);
  assert.equal(bad({ sourceUrl: 'https://made-up.example.com/r' }), null);
});

test('an unsourced reply has no headline, answer or takeaway of its own', () => {
  const v = I.validateIndustryReply(JSON.stringify(REPLY), [], STAGES);
  assert.equal(v.sourced, false);
  assert.equal(v.headline, '');
  assert.equal(v.takeaway, '');
  assert.equal(v.ranking, null);
  assert.equal(v.indicator, null);
});

test('the research step may propose its own value chain (3 to 7 stages)', () => {
  const v = I.validateIndustryReply(
    JSON.stringify({
      ...REPLY,
      valueChain: [
        { key: 'design', label: 'Design' },
        { key: 'fab', label: 'Fabrication' },
        { key: 'pack', label: 'Packaging' },
      ],
      bottlenecks: [{ ...REPLY.bottlenecks[0], stage: 'fab' }],
    }),
    WEB,
    STAGES,
  );
  assert.equal(v.valueChain.length, 3);
  assert.equal(v.bottlenecks[0].stage, 'fab');
});

/* ── end to end, and the report contract ─────────────────────────────────────────────── */

const series = {
  'pinksheet:PINK:Cotton, A Index': monthly(
    '2021-12',
    [...Array(60).keys()].map((i) => 2.6 - i * 0.012),
  ),
  'pinksheet:PINK:Crude oil, Brent': monthly(
    '2021-12',
    [...Array(60).keys()].map((i) => 80 + Math.sin(i / 6) * 8),
  ),
  'pinksheet:PINK:Coffee, Arabica': monthly(
    '2021-12',
    [...Array(60).keys()].map((i) => 5 + i * 0.05),
  ),
  'pinksheet:PINK:Copper': monthly(
    '2021-12',
    [...Array(60).keys()].map((i) => 9000 + i * 20),
  ),
  'epu:EPU.GEPU_current:WLD': monthly(
    '1997-01',
    [...Array(359).keys()].map((i) => 100 + (i % 40)),
  ),
};
const deps = (over = {}) => ({
  seriesHistory: async (source, key) => series[`${source}:${key}`] || [],
  synthesize: async () => ({ answer: JSON.stringify(REPLY), webResults: WEB, webUsed: true }),
  news: async () => [],
  ...over,
});
const run = (q, d = deps()) => O.runAdaptive(R.planAdaptive(q, { now: NOW }), d, { now: NOW });
const walkCites = (v) =>
  Array.isArray(v)
    ? v.flatMap(walkCites)
    : v && typeof v === 'object'
      ? Object.entries(v).flatMap(([k, x]) => (k === 'cites' ? x : walkCites(x)))
      : [];

test('the fashion question composes the reference report from verified data', async () => {
  const report = await run(TRIGGER);
  assert.ok(report);
  const types = report.sections.map((s) => s.type);
  assert.deepEqual(types.slice(0, 9), [
    'lead',
    'key_metrics',
    'ranked_bars',
    'risk_matrix',
    'change_compare',
    'indicator_chart',
    'input_trend',
    'relationship_flow',
    'company_exposure',
  ]);
  for (const t of ['monitor_list', 'analysis', 'margin_model']) assert.ok(types.includes(t), t);
  const lead = report.sections[0];
  assert.equal(lead.kicker, 'Industry research · Apparel and textiles');
  assert.equal(lead.takeaway, 'Fixture takeaway.');
  /* Every component passes its registry contract and every citation resolves. */
  for (const s of report.sections) assert.equal(C.validateComponent(s), null, s.type);
  const ids = new Set(report.sources.map((s) => s.id));
  for (const c of walkCites(report.sections)) assert.ok(ids.has(c), `cite ${c}`);
  assert.ok(!report.sources.some((s) => /made-up/.test(s.url || '')));
  /* Key metrics: four, sourced, tone by meaning. */
  const km = report.sections.find((s) => s.type === 'key_metrics');
  assert.deepEqual(
    km.items.map((m) => m.label),
    [
      'Brands citing trade policy',
      'Global supply chain pressure',
      'Cotton, A Index',
      'Sourcing markets',
    ],
  );
  const cotton = km.items[2];
  assert.equal(cotton.kind, 'Measured');
  assert.equal(cotton.tone, cotton.change.dir === 'down' ? 'favorable' : 'adverse');
  /* Ranked bars: ids, no shares without a valid total, the related finding for Vietnam. */
  const rb = report.sections.find((s) => s.type === 'ranked_bars');
  assert.equal(rb.rows[0].share, null);
  assert.ok(rb.related.VNM.some((x) => x.kind === 'Finding'));
  /* Indicator: selected observations, drawn as bars. Change: percentage points. */
  assert.equal(report.sections.find((s) => s.type === 'indicator_chart').mode, 'selected');
  assert.equal(report.sections.find((s) => s.type === 'change_compare').items[0].change.pp, 12);
  /* Flow: constraints placed by id; companies linked by id. */
  const flow = report.sections.find((s) => s.type === 'relationship_flow');
  assert.equal(flow.basis, 'conceptual');
  assert.deepEqual(
    flow.stages.find((s) => s.key === 'logistics').constraints.map((c) => c.id),
    ['trade-policy'],
  );
  assert.equal(flow.stages.find((s) => s.key === 'manufacturing').companies[0].ticker, 'NKE');
  const rm = report.sections.find((s) => s.type === 'risk_matrix');
  assert.deepEqual(rm.rows[0].regions, ['China', 'Vietnam']);
  assert.equal(rm.rows[0].companies[0].id, 'nke');
  /* Company exposure: the US listing links to company research; HM B does not. */
  const co = report.sections.find((s) => s.type === 'company_exposure');
  assert.equal(co.rows[0].href, '/company-research?ticker=NKE');
  assert.equal(co.rows[1].href, null);
  /* Layout rows reach the report. */
  assert.equal(rb.layout.w, 54);
  assert.equal(co.layout.w, 67);
});

test('research down: datasets only, no assessment asserted, rows adapt', async () => {
  const report = await run(TRIGGER, deps({ synthesize: async () => null }));
  const types = report.sections.map((s) => s.type);
  for (const t of [
    'risk_matrix',
    'relationship_flow',
    'company_exposure',
    'ranked_bars',
    'change_compare',
  ])
    assert.ok(!types.includes(t), t);
  assert.ok(types.includes('input_trend') && types.includes('indicator_chart'));
  assert.match(report.sections[0].headline, /could not be verified/);
  const ind = report.sections.find((s) => s.type === 'indicator_chart');
  assert.equal(ind.mode, 'series', 'a stored consecutive series is a line');
  assert.match(ind.note, /not a measure of this industry/);
  const lim = report.sections.find((s) => s.type === 'limitations').items;
  assert.ok(lim.some((i) => /No supplier ranking/.test(i)));
});

test('every source down: no fabricated report', async () => {
  const report = await run(TRIGGER, {
    seriesHistory: async () => [],
    synthesize: async () => null,
    news: async () => [],
  });
  assert.equal(report, null);
});

test('generalisation: coffee and copper questions chart their own inputs', async () => {
  const coffee = await run(
    'What are the major operational risks facing the global coffee industry?',
  );
  assert.match(coffee.sections.find((s) => s.type === 'input_trend').inputs[0].name, /Coffee/);
  const copper = await run('How could rising copper prices affect industrial manufacturers?');
  assert.equal(copper.sections.find((s) => s.type === 'input_trend').inputs[0].name, 'Copper');
  assert.ok(copper.sections.some((s) => s.type === 'margin_model'));
});

test('generalisation: a dependence question gets no margin model', async () => {
  const r = await run('How dependent is the apparel industry on China?');
  assert.ok(!r.sections.some((s) => s.type === 'margin_model'));
});

test('registry: every emitted type has a contract, and it rejects bad data', () => {
  for (const t of [
    'key_metrics',
    'ranked_bars',
    'risk_matrix',
    'change_compare',
    'indicator_chart',
    'input_trend',
    'relationship_flow',
    'company_exposure',
    'monitor_list',
    'analysis',
    'margin_model',
  ]) {
    const c = C.COMPONENTS[t];
    assert.ok(c && c.required && c.layout && c.a11y && c.empty && c.scenarios.length, t);
  }
  assert.match(
    C.validateComponent({
      type: 'risk_matrix',
      note: 'Assessments',
      rows: [{ id: 'a', constraint: 'X', evidence: 'Y', severity: '87', trend: 'Rising' }],
    }),
    /severity/,
  );
  assert.match(
    C.validateComponent({
      type: 'change_compare',
      items: [
        {
          measure: 'm',
          unit: '%',
          basis: 'survey share',
          previous: { period: '2025', value: 1 },
          latest: { period: '2026', value: 2 },
          change: { pp: null },
          cites: ['S1'],
        },
      ],
    }),
    /point change/,
  );
  assert.match(
    C.validateComponent({
      type: 'key_metrics',
      items: [
        { label: 'a', value: '1', kind: 'Measured', cites: [] },
        { label: 'b', value: '2', kind: 'Measured', cites: ['S1'] },
      ],
    }),
    /no source/,
  );
  assert.match(
    C.validateComponent({
      type: 'company_exposure',
      rows: [{ name: 'A', channel: 'c', basis: 'disclosed', cites: [] }],
    }),
    /disclosed without a source/,
  );
  assert.match(
    C.validateComponent({
      type: 'relationship_flow',
      basis: 'conceptual',
      stages: [
        { key: 'a', label: 'A' },
        { key: 'b', label: 'B' },
      ],
    }),
    /three to seven/,
  );
});

/* ── the page ────────────────────────────────────────────────────────────────────────── */

test('Desk Summary: full width, classification, evidence in the header, key takeaway', () => {
  const css = read('src/components/sonar/sonar-desk-summary.css');
  const jsx = read('src/components/sonar/SonarDeskSummary.jsx');
  assert.doesNotMatch(css, /minmax\(260px, 32%\)|'main side'/);
  assert.doesNotMatch(jsx, /sds-side|<aside/);
  const head = jsx.slice(jsx.indexOf('className="sds-head"'), jsx.indexOf('className="sds-main"'));
  assert.match(head, /<EvidenceControl/);
  assert.match(head, /eyebrow \|\| 'Desk summary'/);
  assert.match(jsx, /Key takeaway:/);
  const report = read('src/components/sonar/adaptive/SonarAdaptiveReport.jsx');
  assert.match(report, /keyTakeaway=\{lead\.takeaway/);
});

test('components render through trusted code, compute through the library, offer no fake alerts', () => {
  const jsx = read('src/components/sonar/adaptive/SonarIndustrySections.jsx');
  assert.match(jsx, /from '@\/lib\/sonar\/adaptive\/industry-math'/);
  assert.doesNotMatch(jsx, /dangerouslySetInnerHTML|new Function|eval\(/);
  const mon = jsx.slice(
    jsx.indexOf('export function MonitorList'),
    jsx.indexOf('export function Analysis'),
  );
  assert.doesNotMatch(mon, /alert|subscribe|notify/i);
  assert.match(jsx, /percentage points/);
  assert.match(jsx, /Not a forecast/);
});
