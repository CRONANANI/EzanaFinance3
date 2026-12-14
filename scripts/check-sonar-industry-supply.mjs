/**
 * Sonar industry supply-chain research (Dec 13 2026).
 *   npm run test:sonar-industry-supply
 *
 * Regression for "Tell me more about the major bottlenecks the supply industry in fashion is
 * facing", which used to match no scenario, fall to the general model with no retrieval and
 * return no source and no chart. Every source here is a fixture (no network, no model): the
 * routing, the arithmetic, the reply validator, the executor end to end and the report
 * contract. A live run is a separate, authorised smoke test.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = await import('@/lib/sonar/adaptive/router.js');
const I = await import('@/lib/sonar/adaptive/industry-supply.js');
const O = await import('@/lib/sonar/adaptive/orchestrator.js');

const NOW = new Date('2026-12-13T15:00:00Z');
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* ── routing ─────────────────────────────────────────────────────────────────────────── */

const INDUSTRY_QUESTIONS = [
  [
    'Tell me more about the major bottlenecks the supply industry in fashion is facing.',
    'fashion',
    'bottlenecks',
  ],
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
  ['What constraints are textile and garment suppliers facing?', 'fashion', 'bottlenecks'],
  [
    'What are the major bottlenecks in the semiconductor industry?',
    'semiconductors',
    'bottlenecks',
  ],
  ['What is limiting global electric vehicle production?', 'automotive', 'bottlenecks'],
  ['Why are aerospace manufacturing lead times increasing?', 'aerospace', 'bottlenecks'],
  [
    'What supply chain risks are pharmaceutical companies facing?',
    'pharmaceuticals',
    'bottlenecks',
  ],
  ['How dependent is the apparel industry on China?', 'fashion', 'dependence'],
  [
    'Which fashion retailers are most exposed to rising transportation costs?',
    'fashion',
    'cost_exposure',
  ],
  ['How could higher cotton prices affect fashion retail margins?', 'fashion', 'input_margin'],
];

for (const [q, industry, intent] of INDUSTRY_QUESTIONS)
  test(`routes to industry supply research: ${q}`, () => {
    const plan = R.planAdaptive(q, { now: NOW });
    assert.equal(plan.primaryScenario, 'C10');
    assert.equal(plan.executable, true, plan.audit.missing.join('; '));
    assert.equal(plan.industry?.industry, industry);
    assert.equal(plan.industry?.intent, intent);
  });

test('the dependence question keeps its country', () => {
  const plan = R.planAdaptive('How dependent is the apparel industry on China?', { now: NOW });
  assert.equal(plan.industry.country, 'China');
});

test('unrelated questions do not get industry research', () => {
  for (const q of [
    'What is NVIDIA’s RSI?',
    'How is Brazil’s economy doing?',
    'Who will replace Jensen Huang?',
    'What is the difference between nominal and real interest rates?',
    'What are the largest economies in the world?',
    'Is the fashion week in Paris worth attending?',
  ]) {
    const plan = R.planAdaptive(q, { now: NOW });
    assert.equal(plan.industry, null, q);
  }
});

test('a named company keeps its own route', () => {
  assert.equal(
    I.industryIntent('What supply chain bottlenecks does Nike face?', { hasCompany: true }),
    null,
  );
});

/* ── arithmetic ──────────────────────────────────────────────────────────────────────── */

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

test('year on year is matched by month, never by position', () => {
  const pts = monthly(
    '2025-01',
    [...Array(23).keys()].map((i) => 100 + i),
  );
  const y = I.yearOnYear(pts);
  assert.equal(y.last.period, '2026-11');
  assert.equal(y.prior.period, '2025-11');
  assert.equal(Number(y.changePct.toFixed(3)), Number(((122 / 110 - 1) * 100).toFixed(3)));
  /* The month a year back is missing: no change is computed. */
  const gap = pts.filter((p) => p.period !== '2025-11');
  assert.equal(I.yearOnYear(gap).changePct, null);
});

test('rebasing keeps gaps as gaps and starts where every series has a value', () => {
  const a = {
    name: 'A',
    points: monthly(
      '2024-01',
      [...Array(14).keys()].map((i) => 2 + i * 0.1),
    ),
  };
  const bVals = [...Array(14).keys()].map((i) => 50 + i);
  const b = { name: 'B', points: monthly('2024-01', bVals).filter((_, i) => i !== 0 && i !== 5) };
  const r = I.rebaseMonthly([a, b]);
  assert.equal(r.base, '2024-02');
  assert.equal(r.series[0].values[0], 100);
  assert.equal(r.series[1].values[0], 100);
  assert.equal(r.series[1].values[4], null, 'June 2024 is missing in B: a gap, not zero');
  assert.equal(r.categories[0], 'Feb 2024');
});

test('margin model: deterministic arithmetic on the stated assumptions', () => {
  const base = I.marginModel({ ...I.MARGIN_DEFAULTS, materialChange: 0, freightChange: 0 });
  assert.deepEqual([base.before, base.after, base.changePp], [50, 50, 0]);
  /* COGS 50; materials 30% of it up 10% = 1.5; freight 8% up 20% = 0.8; added 2.3. */
  const m = I.marginModel(I.MARGIN_DEFAULTS);
  assert.equal(m.addedCost, 2.3);
  assert.equal(m.after, 47.7);
  /* A 10pp tariff on 60% imported COGS adds 3 more; half recovered in price. */
  const t = I.marginModel({ ...I.MARGIN_DEFAULTS, tariffChange: 10, passThrough: 50 });
  assert.equal(t.addedCost, 5.3);
  assert.equal(t.recovered, 2.65);
  assert.equal(t.after, Number((((102.65 - 55.3) / 102.65) * 100).toFixed(2)));
});

/* ── the research reply ──────────────────────────────────────────────────────────────── */

const WEB = [
  {
    url: 'https://www.usfashionindustry.org/research/benchmarking-2026',
    title: 'Fashion Industry Benchmarking Study 2026 (fixture)',
  },
  { url: 'https://otexa.trade.gov/msrcat.htm', title: 'OTEXA major shippers report (fixture)' },
  {
    url: 'https://www.newyorkfed.org/research/policy/gscpi',
    title: 'Global Supply Chain Pressure Index (fixture)',
  },
  {
    url: 'https://www.sec.gov/Archives/edgar/data/320187/nike-10k.htm',
    title: 'NIKE, Inc. Form 10-K (fixture)',
  },
];
const STAGES = I.INDUSTRY_BY_KEY.fashion.stages.map((s) => s.key);
const REPLY = {
  headline: 'Fashion’s supply chain is becoming more expensive and more fragmented',
  answer:
    'Trade policy is the leading constraint for apparel brands, followed by concentrated sourcing. Most surveyed companies name tariffs as a top concern. Higher landed costs reach gross margins unless prices rise.',
  bottlenecks: [
    {
      constraint: 'Trade policy',
      stage: 'retail',
      severity: 'Very high',
      direction: 'Rising',
      evidence: 'Surveyed brands rank tariffs as their top concern.',
      transmission: 'Duties raise landed cost and cost of goods sold.',
      sourceUrls: ['https://www.usfashionindustry.org/research/benchmarking-2026'],
    },
    {
      constraint: 'Supplier concentration',
      stage: 'manufacturing',
      severity: '87%',
      direction: 'Sideways',
      evidence: 'A few countries supply most US apparel imports.',
      transmission: 'Shifting suppliers takes time and raises unit costs.',
      sourceUrls: ['https://otexa.trade.gov/msrcat.htm'],
    },
    {
      constraint: 'Labor',
      stage: 'nowhere',
      severity: 'Moderate',
      direction: 'Stable',
      evidence: 'Wage pressure varies by country.',
      transmission: 'Unit labor costs.',
      sourceUrls: ['https://made-up.example.com/labor'],
    },
  ],
  findings: [
    {
      label: 'Sourcing',
      title: 'Imports are concentrated in a few countries',
      text: 'Vietnam, Bangladesh and China lead non-knitted apparel imports.',
      sourceUrls: ['https://otexa.trade.gov/msrcat.htm'],
    },
  ],
  figures: [
    {
      label: 'Brands citing trade policy',
      value: '92%',
      period: '2026 survey',
      sourceUrl: 'https://www.usfashionindustry.org/research/benchmarking-2026',
    },
    {
      label: 'Invented figure',
      value: '45%',
      period: '2026',
      sourceUrl: 'https://made-up.example.com/x',
    },
    {
      label: 'No number',
      value: 'many',
      period: '2026',
      sourceUrl: 'https://otexa.trade.gov/msrcat.htm',
    },
  ],
  companies: [
    {
      name: 'NIKE, Inc.',
      ticker: 'nke',
      channel: 'Sources most footwear from Vietnam, Indonesia and China.',
      basis: 'disclosed',
      sourceUrls: ['https://www.sec.gov/Archives/edgar/data/320187/nike-10k.htm'],
    },
    {
      name: 'Some Retailer',
      ticker: 'XYZ',
      channel: 'Imports apparel.',
      basis: 'disclosed',
      sourceUrls: [],
    },
  ],
  counter: 'Supply chain pressure readings have been near their long-run average.',
  watch: ['Tariff rulings', 'Container freight rates'],
  followups: ['How dependent is the apparel industry on China?'],
};

test('reply validator keeps only what retrieved sources support', () => {
  const v = I.validateIndustryReply(JSON.stringify(REPLY), WEB, STAGES);
  assert.equal(v.sourced, true);
  const [tp, sc, labor] = v.bottlenecks;
  assert.equal(tp.severity, 'Very high');
  assert.equal(sc.severity, null, 'a percentage is not an allowed severity');
  assert.equal(sc.direction, 'Unclear');
  assert.equal(labor.stage, null, 'unknown stage key dropped');
  assert.deepEqual(labor.sourceUrls, [], 'a URL the search never returned is dropped');
  assert.equal(labor.interpretation, true);
  assert.deepEqual(
    v.figures.map((f) => f.label),
    ['Brands citing trade policy'],
  );
  assert.equal(v.companies[0].ticker, 'NKE');
  assert.equal(v.companies[0].basis, 'disclosed');
  assert.equal(v.companies[1].basis, 'inferred', 'disclosed needs a source');
});

test('an unsourced reply has no headline or answer of its own', () => {
  const v = I.validateIndustryReply(JSON.stringify(REPLY), [], STAGES);
  assert.equal(v.sourced, false);
  assert.equal(v.headline, '');
  assert.equal(v.answer, '');
  assert.equal(v.figures.length, 0);
});

/* ── the executor and the report contract ────────────────────────────────────────────── */

const cotton = monthly(
  '2021-12',
  [...Array(60).keys()].map((i) => 2.6 - i * 0.012),
);
const brent = monthly(
  '2021-12',
  [...Array(60).keys()].map((i) => 80 + Math.sin(i / 6) * 8),
);
const epu = monthly(
  '2021-12',
  [...Array(60).keys()].map((i) => 250 + i * 2),
);
const series = {
  'pinksheet:PINK:Cotton, A Index': cotton,
  'pinksheet:PINK:Crude oil, Brent': brent,
  'epu:EPU.GEPU_current:WLD': epu,
};
const deps = (over = {}) => ({
  seriesHistory: async (source, key) => series[`${source}:${key}`] || [],
  synthesize: async () => ({ answer: JSON.stringify(REPLY), webResults: WEB, webUsed: true }),
  news: async () => [],
  ...over,
});

test('the fashion question runs end to end with sources, figures and charts', async () => {
  const plan = R.planAdaptive(INDUSTRY_QUESTIONS[0][0], { now: NOW });
  const report = await O.runAdaptive(plan, deps(), { now: NOW });
  assert.ok(report, 'a report, not a fallback');
  const types = report.sections.map((s) => s.type);
  assert.equal(types[0], 'lead');
  for (const t of [
    'kpi_strip',
    'series_chart',
    'bottleneck_assessment',
    'supply_chain_flow',
    'key_findings',
    'impact_network',
    'margin_model',
    'watchpoints',
  ])
    assert.ok(types.includes(t), t);
  assert.ok(types.indexOf('series_chart') < types.indexOf('bottleneck_assessment'));
  const lead = report.sections[0];
  assert.equal(lead.headline, REPLY.headline);
  assert.ok(lead.cites.length > 0, 'the lead cites what supports it');
  /* Every citation resolves to a source in the registry; the registry has no duplicates. */
  const ids = new Set(report.sources.map((s) => s.id));
  assert.equal(ids.size, report.sources.length);
  const walk = (v) =>
    Array.isArray(v)
      ? v.flatMap(walk)
      : v && typeof v === 'object'
        ? Object.entries(v).flatMap(([k, x]) => (k === 'cites' ? x : walk(x)))
        : [];
  for (const c of walk(report.sections)) assert.ok(ids.has(c), `cite ${c} resolves`);
  assert.ok(!report.sources.some((s) => /made-up/.test(s.url || '')), 'no invented URL survives');
  /* Key figures: measured inputs, the proxy and the one sourced reported figure. */
  const kpi = report.sections.find((s) => s.type === 'kpi_strip');
  assert.deepEqual(
    kpi.items.map((k) => k.kind),
    ['Measured', 'Measured', 'Proxy', 'Reported'],
  );
  assert.equal(kpi.items[3].value, '92%');
  /* Two inputs in different units: rebased to 100, never on one raw axis. */
  const chart = report.sections.find((s) => s.type === 'series_chart');
  assert.match(chart.note, /= 100/);
  assert.equal(chart.series.length, 2);
  for (const s of chart.series) assert.equal(s.values[0], 100);
  /* The assessment is labelled; the unsourced row says it is a reading. */
  const bn = report.sections.find((s) => s.type === 'bottleneck_assessment');
  assert.match(bn.note, /analytical assessments/);
  assert.equal(bn.rows.find((r) => r.constraint === 'Labor').interpretation, true);
  /* Companies: the disclosed one is cited, the other is an inference. */
  const pm = report.sections.find((s) => s.type === 'impact_network');
  assert.equal(pm.rows[1].assessmentLabel, 'Industry inference');
  /* The stage diagram places constraints only where the research tied them. */
  const flow = report.sections.find((s) => s.type === 'supply_chain_flow');
  assert.deepEqual(flow.stages.find((s) => s.key === 'retail').constraints, ['Trade policy']);
  assert.deepEqual(flow.stages.find((s) => s.key === 'materials').constraints, []);
});

test('with live research down, Sonar answers from its datasets and says what is missing', async () => {
  const plan = R.planAdaptive(INDUSTRY_QUESTIONS[0][0], { now: NOW });
  const report = await O.runAdaptive(plan, deps({ synthesize: async () => null }), { now: NOW });
  const types = report.sections.map((s) => s.type);
  assert.ok(!types.includes('bottleneck_assessment'), 'no bottleneck is asserted from memory');
  assert.ok(!types.includes('supply_chain_flow'), 'no empty stage diagram');
  assert.ok(types.includes('series_chart'));
  const lead = report.sections[0];
  assert.match(lead.headline, /could not be verified/);
  assert.match(lead.text, /no bottleneck is asserted from memory/);
  assert.doesNotMatch(
    lead.text,
    /To answer your question properly|If you have specific indicators/,
  );
  const lim = report.sections.find((s) => s.type === 'limitations');
  assert.ok(lim.items.some((i) => /did not complete/.test(i)));
});

test('every source down: no fabricated report', async () => {
  const plan = R.planAdaptive(INDUSTRY_QUESTIONS[0][0], { now: NOW });
  const report = await O.runAdaptive(
    plan,
    { seriesHistory: async () => [], synthesize: async () => null, news: async () => [] },
    { now: NOW },
  );
  /* C10 falls back to the sourced brief, which also declines: the old pipeline answers. */
  assert.equal(report, null);
});

test('an industry with no stored input series still answers, and says so', async () => {
  const plan = R.planAdaptive('What supply chain risks are pharmaceutical companies facing?', {
    now: NOW,
  });
  const report = await O.runAdaptive(plan, deps(), { now: NOW });
  const types = report.sections.map((s) => s.type);
  assert.ok(!types.includes('series_chart'), 'no chart without data');
  const lim = report.sections.find((s) => s.type === 'limitations');
  assert.ok(lim.items.some((i) => /no benchmark input price series/.test(i)));
});

/* ── the Desk Summary layout ─────────────────────────────────────────────────────────── */

test('the shared Desk Summary is full width on every viewport', () => {
  const css = read('src/components/sonar/sonar-desk-summary.css');
  const jsx = read('src/components/sonar/SonarDeskSummary.jsx');
  assert.doesNotMatch(css, /minmax\(260px, 32%\)|minmax\(230px, 38%\)|'main side'|'side side'/);
  assert.doesNotMatch(jsx, /sds-side|<aside/);
  assert.match(jsx, /Evidence &amp; sources/);
  assert.match(jsx, /aria-expanded=\{open\}/);
  /* The skeleton matches: no evidence column bone. */
  const skel = jsx.slice(jsx.indexOf('export function SonarDeskSummarySkeleton'));
  assert.doesNotMatch(skel, /sds-bone--card|sds-bone--chart/);
});

test('the margin model on the page uses the library arithmetic', () => {
  const jsx = read('src/components/sonar/adaptive/SonarIndustrySections.jsx');
  assert.match(jsx, /from '@\/lib\/sonar\/adaptive\/industry-margin'/);
  assert.match(jsx, /Not a forecast/);
});
