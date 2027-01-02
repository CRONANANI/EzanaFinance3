/**
 * Which components an answer shows, which leads, and how they are sized (Jan 2 2027).
 *
 *   node --test --import ./scripts/register-sonar-loader.mjs scripts/check-sonar-selection.mjs
 *
 * The questions here are development examples. They informed the code, so none may be counted as an unseen
 * question in an evaluation. Companies and figures are invented.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COMPONENT_CONTRACTS,
  SHAPES,
  contractOf,
  purposeOf,
} from '../src/lib/sonar/presentation/component-contracts.js';
import {
  LEFT_OUT,
  TIERS,
  saysOf,
  selectComponents,
  withTiers,
} from '../src/lib/sonar/presentation/select.js';
import {
  OBJECTIVE_VIEWS,
  PANEL_VIEWS,
  panelComponents,
} from '../src/lib/sonar/presentation/panel-components.js';
import { PANEL_SOURCE } from '../src/lib/sonar/presentation/panel-source.js';
import { researchDashboard } from '../src/lib/sonar/presentation/answer-dashboard.js';
import { boardOrder, boardPanels } from '../src/lib/sonar/presentation/board-panels.js';
import {
  distinctFindings,
  distinctLines,
  distinctSources,
} from '../src/lib/sonar/presentation/emphasis.js';
import { viewFromResearch } from '../src/lib/sonar/companion/view.js';
import { FIGURES } from '../src/lib/sonar/finance/figure-contract.js';
import { OBJECTIVES, readResearchIntent } from '../src/lib/sonar/semantic/research-intent.js';
import { groupBeside, shockAsk } from '../src/lib/sonar/commodity/ask.js';
import { besideMarket } from '../src/lib/sonar/universe/ask.js';
import { statisticsStudies } from '../src/lib/sonar/universe/studies.js';
import { insiderPanel } from '../src/lib/sonar/engine/live-datasets.js';
import { composeDashboard } from '../src/lib/sonar/dashboard/compose.js';
import { emptyArea, packRows, repack } from '../src/lib/sonar/dashboard/layout.js';
import { buildStoredDashboard } from '../src/lib/sonar/presentation/stored-dashboard.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, '');

/* ── invented evidence ─────────────────────────────────────────────────── */

const YEARS = [2025, 2024, 2023, 2022].map((y, i) => ({
  periodEnd: `${y}-12-31`,
  fiscalYear: y,
  revenue: 9e10 - i * 1.5e10,
  operatingIncome: 3e10 - i * 5e9,
  netIncome: 2e10 - i * 4e9,
  freeCashFlow: 1.5e10 - i * 2e9,
}));
const contracts = (size) => ({
  lastComplete: 2025,
  years: [2025, 2024, 2023, 2022].map((fy, i) => ({
    fy,
    amount: size * (1 - i * 0.1),
    awards: 20,
  })),
  agencies: [
    { agency: 'Department A', amount: size * 0.6 },
    { agency: 'Department B', amount: size * 0.4 },
  ],
});
const EXPECT = {
  asOf: '2026-12-01',
  forward: [
    { fiscalYearEnd: '2026-12-31', revenueAvg: 1.1e11, analysts: 30 },
    { fiscalYearEnd: '2027-12-31', revenueAvg: 1.3e11, analysts: 22 },
  ],
};
const MEMBER = {
  name: 'Member M',
  buys12m: [
    { ticker: 'AAA', company: 'A Co', count: 2, last: '2026-10-01', range: '$1M–$5M' },
    { ticker: 'BBB', company: 'B Co', count: 1, last: '2026-09-01', range: '$250K–$500K' },
  ],
  sells12m: [{ ticker: 'CCC', company: 'C Co', count: 1, last: '2026-08-01', range: '$1M–$5M' }],
  holdings: [
    { ticker: 'AAA', company: 'A Co', share: 0.5, est: 5e6 },
    { ticker: 'BBB', company: 'B Co', share: 0.3, est: 3e6 },
    { ticker: 'CCC', company: 'C Co', share: 0.2, est: 2e6 },
  ],
};
const INSIDERS = insiderPanel({
  ticker: 'NEWC',
  since: '2026-06-01',
  rows: [
    {
      code: 'S',
      date: '2026-11-03',
      insider: 'P One',
      title: 'Director',
      shares: 1000,
      value: 2e5,
    },
    { code: 'P', date: '2026-10-03', insider: 'P Two', title: 'CFO', shares: 500, value: 1e5 },
    { code: 'A', date: '2026-10-04', insider: 'P Two', shares: 9e5, value: 9e9 },
    { code: 'S', derivative: true, date: '2026-10-05', insider: 'P Two', shares: 9e5, value: 9e9 },
  ],
});
const draw = (panels, objectives, question = '', x = {}) =>
  panelComponents(panels, objectives, { ticker: 'NEWC', question, ...x });
const ids = (p) => p.charts.map((c) => c.id);

/* ── contracts ─────────────────────────────────────────────────────────── */

test('every view has a contract, a figure definition and a source, and every contract has a view', () => {
  for (const id of Object.keys(PANEL_VIEWS)) {
    const k = COMPONENT_CONTRACTS[id];
    assert.ok(k, `${id} has no contract`);
    assert.ok(FIGURES[id], `${id} has no figure definition`);
    assert.ok(k.purpose && k.about && k.measure, id);
    assert.ok(SHAPES.includes(k.shape), `${id}: ${k.shape}`);
    assert.ok(k.least >= 1 && k.entities.length, id);
    for (const o of k.answers) assert.ok(OBJECTIVES[o] || OBJECTIVE_VIEWS[o], `${id}: ${o}`);
    for (const p of PANEL_VIEWS[id].from)
      if (!['analysis', 'correlation', 'reasoning'].includes(p))
        assert.ok(PANEL_SOURCE[p], `${id}: ${p}`);
  }
  for (const [id, k] of Object.entries(COMPONENT_CONTRACTS))
    if (k.shape !== 'reason') assert.ok(PANEL_VIEWS[id], `${id} has no view`);
});

test('a contract names what it needs, what it rests on and how wide it is', () => {
  const { charts } = draw({ financials: { years: YEARS } }, ['fundamentals']);
  const k = contractOf(charts[0]);
  assert.ok(k.requires.length && k.sources.length);
  assert.ok(k.evidence.definition && k.size.min && k.size.h);
});

test('no company, person, country or commodity is written into the selection', () => {
  for (const f of ['select', 'component-contracts', 'ideas'])
    assert.doesNotMatch(
      code(`src/lib/sonar/presentation/${f}.js`),
      /nvidia|tesla|pelosi|anthropic|ukraine|iran|\bbrent\b/i,
      f,
    );
});

/* ── the question decides ──────────────────────────────────────────────── */

test('data that arrived is not a reason to draw it', () => {
  const panels = {
    financials: { years: YEARS },
    insiderTrades: INSIDERS,
    pay: {
      years: [
        { fiscalYear: 2025, total: 2e7 },
        { fiscalYear: 2024, total: 1e7 },
      ],
    },
  };
  const plain = draw(panels, ['fundamentals'], 'How are results developing?');
  assert.ok(!ids(plain).includes('insiderMonths') && !ids(plain).includes('payYears'));
  const pay = draw(panels, ['leadership'], 'How is the chief executive paid?');
  assert.ok(ids(pay).includes('payYears'));
  const insiders = draw(panels, ['ownership'], 'Are insiders selling?');
  assert.deepEqual(ids(insiders), ['insiderMonths', 'insiderTrades']);
});

test('only open-market trades count as insiders buying or selling', () => {
  assert.equal(INSIDERS.total, 2);
  assert.deepEqual(
    INSIDERS.months.map((m) => [m.bought, m.sold]),
    [
      [1e5, 0],
      [0, 2e5],
    ],
  );
  assert.equal(insiderPanel({ ticker: 'X', rows: [{ code: 'A', date: '2026-01-01' }] }), null);
});

test('the same records answer two questions about a member in two ways', () => {
  const p = { politician: MEMBER };
  const bought = draw(p, ['political_regulatory'], 'Which stocks has the member purchased?');
  assert.equal(ids(bought)[0], 'memberTrades');
  assert.ok(
    bought.charts[0].rows.every((r) => /^Bought/.test(r.text)),
    'only what was asked',
  );
  const spread = draw(p, ['political_regulatory'], 'How diversified is the member’s portfolio?');
  assert.equal(ids(spread)[0], 'memberHoldings');
  assert.match(spread.charts[0].note, /Estimated.*Not verified/);
});

test('an estimate is never drawn as a result', () => {
  const { charts } = draw(
    { financials: { years: YEARS }, expectations: EXPECT },
    ['valuation'],
    'Is it overvalued given its expected growth?',
  );
  const c = charts.find((x) => x.id === 'estimates');
  assert.ok(c);
  const future = c.columns.filter((x) => /2026|2027/.test(x.x));
  assert.equal(future.length, 2);
  assert.ok(future.every((x) => x.open && /est/.test(x.x)));
  assert.ok(c.columns.filter((x) => !/est/.test(x.x)).every((x) => !x.open));
  assert.match(c.note, /not a result/);
  /* It holds the reported years too, so the plain history is not drawn beside it. */
  assert.ok(!charts.some((x) => x.id === 'revenueYears'));
});

test('each part of a question gets its best component before any part gets a second', () => {
  const p = {
    financials: { years: YEARS },
    expectations: EXPECT,
    contractsProfile: contracts(4e10),
  };
  const got = draw(
    p,
    ['valuation', 'government_dependency'],
    'Is it overvalued given its revenue growth and government contract exposure?',
    { per: 1 },
  );
  const at = ids(got);
  assert.ok(['estimates', 'revenueYears'].includes(at[0]));
  assert.ok(at.includes('contractYears'));
});

test('a figure too small to matter is left out, unless the question is about it', () => {
  const p = { financials: { years: YEARS }, contractsProfile: contracts(2e7) };
  const quiet = draw(p, ['valuation', 'government_dependency'], 'What is it worth?', { per: 1 });
  assert.ok(!ids(quiet).includes('contractYears'));
  assert.ok(quiet.left.some((x) => x.id === 'contractYears' && x.why === 'immaterial'));
  const asked = draw(
    p,
    ['government_dependency'],
    'How much does it depend on government contracts?',
  );
  assert.ok(ids(asked).includes('contractYears'), '"almost none" is an answer');
});

test('what is left out has a reason a person can read, and nothing is left out silently', () => {
  const c = (id, type = 'bars', n = 3, title = id) => ({
    id,
    type,
    title,
    rows: Array.from({ length: n }, (_, i) => ({ value: i + 1 })),
  });
  const list = [c('holders'), c('fundsHolding'), c('segments', 'bars', 1), c('regions')];
  const { chosen, left } = selectComponents(list, {
    question: 'Who owns it?',
    objectives: ['ownership'],
    room: 2,
  });
  assert.equal(chosen[0].id, 'holders');
  assert.equal(chosen.length + left.length, list.length);
  for (const x of left) assert.equal(x.label, LEFT_OUT[x.why]);
});

test('one measure in one shape is said once, and the same question always gives the same answer', () => {
  const a = {
    id: 'revenueYears',
    type: 'columns',
    title: 'Revenue',
    columns: [{ values: [1] }, { values: [2] }],
  };
  const b = { ...a, id: 'estimates' };
  assert.equal(saysOf(a), saysOf(b));
  const ctx = { question: 'Is it growing?', objectives: ['valuation'] };
  const first = selectComponents([a, b], ctx);
  assert.equal(first.chosen.length, 1);
  assert.equal(first.left[0].why, 'repeats');
  assert.deepEqual(selectComponents([a, b], ctx), first);
});

test('a component missing most of its data gives way, and one that fails costs only itself', () => {
  const full = {
    id: 'holders',
    type: 'bars',
    title: 'Holders',
    rows: [{ value: 1 }, { value: 2 }, { value: 3 }],
  };
  const thin = {
    id: 'holderTrend',
    type: 'columns',
    title: 'Trend',
    columns: [{ values: [1] }, { values: [null] }, { values: [null] }, { values: [null] }],
  };
  const { left } = selectComponents([thin, full], { objectives: ['ownership'] });
  assert.ok(left.some((x) => x.id === 'holderTrend' && x.why === 'too_little'));
  const got = draw({ financials: { years: YEARS }, expectations: { forward: 'broken' } }, [
    'valuation',
  ]);
  assert.ok(ids(got).includes('revenueYears'));
});

/* ── order, tiers and the two surfaces ─────────────────────────────────── */

const state = (panels, intent, question, x = {}) => ({
  status: 'done',
  panels,
  plan: {
    runId: 'r1',
    plan: { brief: { intent, also: x.also || [] } },
    spec: { question, subject: { kind: 'company', id: 'NEWC', label: 'Newco' } },
  },
  run: { runId: 'r1', headline: 'Headline.', summary: 'Summary.' },
  report: { keyFindings: [] },
  analysis: { visualizations: x.visuals || [], metrics: [] },
});
const VISUAL = {
  id: 'revenue_line',
  type: 'line',
  title: 'Revenue',
  unit: 'USD',
  series: YEARS.map((y) => ({ x: y.periodEnd, y: y.revenue })).reverse(),
};

test('three places in the order, in words, and never a number', () => {
  const d = researchDashboard(
    viewFromResearch(
      state({ financials: { years: YEARS } }, 'fundamentals', 'How is revenue growing?'),
    ),
  );
  for (const c of [d.primary, ...d.secondary.filter((x) => x.type !== 'kpis')])
    assert.ok(TIERS.includes(c.tier), c.id);
  assert.equal(d.primary.tier, 'primary');
  assert.doesNotMatch(JSON.stringify(d), /"rank":|"score":|"priority":/);
  const t = withTiers(
    [
      { id: 'holders', type: 'bars' },
      { id: 'balance', type: 'kpis' },
    ],
    { question: 'Who owns it?', objectives: ['ownership'] },
  );
  assert.equal(t[1].tier, 'supplementary');
});

test('the page and the assistant show one selection, and the page leads with the same component', () => {
  const s = state(
    { financials: { years: YEARS }, insiderTrades: INSIDERS },
    'ownership',
    'Are insiders selling?',
  );
  const d = researchDashboard(viewFromResearch(s));
  const page = boardPanels(s);
  const shown = new Set([d.primary, ...d.secondary].map((c) => c.id));
  assert.ok(page.length);
  for (const c of page.filter((x) => x.type !== 'kpis')) assert.ok(shown.has(c.id), c.id);
  assert.equal(boardOrder(s, page).lead, d.primary.id);
  const spec = composeDashboard({
    question: 'Are insiders selling?',
    lead: d.primary.id,
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      ...page.map((c) => ({
        id: `panel:${c.id}`,
        type: 'answer_panel',
        leads: c.id === d.primary.id,
        tier: c.tier,
      })),
    ],
  });
  assert.equal(spec.cards.find((c) => c.region === 'primary').id, `panel:${d.primary.id}`);
});

test('a caveat and a large figure belong to what is shown and to the first part', () => {
  const d = researchDashboard(
    viewFromResearch(state({ insiderTrades: INSIDERS }, 'ownership', 'Are insiders selling?')),
  );
  assert.deepEqual(d.beside, [], 'no 13F figure is shown, so its caveat is not either');
  const two = researchDashboard({
    ...viewFromResearch(
      state(
        { financials: { years: YEARS }, contractsProfile: contracts(4e10) },
        'valuation',
        'Is it overvalued given its government contract exposure?',
      ),
    ),
    objectives: ['valuation', 'government_dependency'],
  });
  assert.equal(two.main, null, 'contract dollars do not answer whether it is overvalued');
});

test('a chart of the analysis step that repeats a panel is dropped on both surfaces', () => {
  const s = state({ financials: { years: YEARS } }, 'fundamentals', 'How is revenue growing?', {
    visuals: [VISUAL],
  });
  const d = researchDashboard(viewFromResearch(s));
  assert.ok(![d.primary, ...d.secondary].some((c) => c.id === VISUAL.id));
  assert.ok(d.left.some((x) => x.id === VISUAL.id && x.why === 'repeats'));
  const page = boardPanels(s);
  assert.deepEqual(boardOrder(s, page).repeats, [VISUAL.id]);
  const spec = composeDashboard({
    question: 'How is revenue growing?',
    repeats: [VISUAL.id],
    candidates: [{ id: 'chart:1', type: 'visual', vis: VISUAL, role: 'primary' }],
  });
  assert.ok(spec.rejected.some((r) => r.id === 'chart:1' && r.reason === 'redundant'));
});

test('a stored answer keeps what it was given', () => {
  const s = state({ financials: { years: YEARS } }, 'fundamentals', 'How is revenue growing?');
  const kept = buildStoredDashboard(s);
  assert.equal(kept.dashboard.primary.tier, 'primary');
  assert.equal(kept.dashboard.left, undefined, 'the working is not stored with the answer');
  const old = structuredClone(kept.dashboard);
  for (const c of [old.primary, ...old.secondary].filter(Boolean)) delete c.tier;
  const d = researchDashboard({
    ...viewFromResearch(s),
    stored: { dashboard: old, asOf: kept.asOf },
  });
  assert.equal(d.primary.id, kept.dashboard.primary.id, 'one from before tiers opens as before');
});

test('the assistant folds what only adds to the answer', () => {
  const src = read('src/components/sonar/answer/ResearchAnswer.jsx');
  assert.match(src, /tier === 'supplementary'/);
  assert.match(src, /title="Related figures"/);
});

/* ── saying a thing once ───────────────────────────────────────────────── */

test('a statement made twice is kept once, and one with a new figure is not the same statement', () => {
  const a = 'Revenue rose strongly last year because data center demand was high.';
  assert.deepEqual(distinctLines([a, `${a} `]), [a]);
  assert.deepEqual(
    distinctLines(
      [`Revenue rose strongly last year, 40% because data center demand was high.`],
      [a],
    ).length,
    1,
  );
  assert.deepEqual(distinctLines(['Limited data.', 'Old data.']), ['Limited data.', 'Old data.']);
  assert.equal(distinctFindings([{ title: a }, { text: a }, { title: 'Debt fell.' }]).length, 2);
});

test('one article cited by two parts is one source, and two records of one dataset are two', () => {
  const s = distinctSources([
    { id: 1, title: 'A story', url: 'https://www.example.com/a-story/?utm=1' },
    { id: 2, title: 'A story', url: 'http://example.com/a-story' },
    { id: 3, title: 'Another record', url: 'https://example.com/a-story' },
    { id: 4, title: 'No link', url: null },
    { id: 5, title: 'No link', url: null },
  ]);
  assert.deepEqual(
    s.map((x) => x.id),
    [1, 3, 4, 5],
  );
});

/* ── questions with more than one part ─────────────────────────────────── */

const reads = (q, c = { ticker: 'NEWC', name: 'Newco' }) =>
  readResearchIntent(q, { company: c, companies: c ? [c] : [], sector: null });

test('a judgement leads, and what it is asked to weigh is evidence for it', () => {
  const r = reads('Is Newco overvalued given its revenue growth and government contract exposure?');
  assert.equal(r.primary, 'valuation');
  assert.ok(r.secondary.includes('government_dependency'));
  assert.equal(
    reads('How dependent is Newco on government contracts?').primary,
    'government_dependency',
  );
  assert.deepEqual(
    reads('Is Newco cheap given where earnings are heading?').secondary,
    [],
    'results are part of the judgement and not a second question',
  );
  /* Nothing clear before "given": the question is read whole, as it was. */
  assert.equal(reads('Does the price of Newco make sense given its growth?').primary, 'valuation');
});

test('a question about a market and an industry is two parts with two kinds of evidence', () => {
  const q = 'How does war affect oil prices, and which energy companies could be exposed?';
  assert.equal(shockAsk(q).lead, 'brent');
  assert.deepEqual(groupBeside(q).group, { kind: 'sector', id: 'Energy' });
  const air = 'How do oil price shocks affect inflation and airline profitability?';
  assert.equal(groupBeside(air).group.id, 'airlines');
  assert.equal(besideMarket(groupBeside(air), 'oil').rank, 'operating_margin');
  for (const x of [
    'How does war affect oil and gas prices?',
    'How does war affect oil prices?',
    'Which energy companies could be exposed?',
    'How do wars affect gold and silver?',
  ])
    assert.equal(groupBeside(x), null, x);
  assert.equal(shockAsk('How does war affect oil at a company?', { companies: 1 }), null);
  assert.equal(shockAsk('Which oil stocks should I buy in a war?'), null);
});

test('results of an industry beside a market are never called its exposure to that market', () => {
  const rec = (i) => ({
    ticker: `C${i}`,
    end: '2025-12-31',
    now: { revenue: 1e10, operating_income: 1e9 * (i + 1) },
    prior: { revenue: 9e9, operating_income: 9e8 },
  });
  const u = {
    label: 'Airlines',
    kind: 'industry',
    eligible: 12,
    limits: [],
    criteria: '',
    cut: false,
  };
  const q = {
    universe: u,
    records: Array.from({ length: 12 }, (_, i) => rec(i % 9)),
    measures: ['operating_margin'],
    rank: 'operating_margin',
  };
  const out = statisticsStudies({ ...q, beside: 'Brent crude' });
  assert.ok(out.length);
  for (const s of out)
    assert.ok(
      s.notes.some((n) => /is not measured/.test(n)),
      s.id,
    );
  for (const s of statisticsStudies(q))
    assert.ok(!(s.notes || []).some((n) => /not measured/.test(n)));
});

/* ── sizes ─────────────────────────────────────────────────────────────── */

const cards = (hs) => hs.map((h, i) => ({ id: `c${i}`, span: 6, min: 4, h, flow: 0 }));

test('cards change places once the real heights close a clear part of the empty area, and not otherwise', () => {
  const items = cards([300, 300, 300, 300]);
  const places = packRows(items);
  const same = new Map(places.map((p) => [p.id, { h: 300, span: p.span }]));
  assert.equal(repack(items, places, same), null, 'nothing was wrong');
  const near = new Map(places.map((p, i) => [p.id, { h: 300 + i * 8, span: p.span }]));
  assert.equal(repack(items, places, near), null, 'a few pixels are not worth a move');
  const real = new Map(places.map((p, i) => [p.id, { h: [900, 250, 260, 280][i], span: p.span }]));
  const next = repack(items, places, real);
  assert.ok(next);
  assert.deepEqual(
    next.map((p) => p.id),
    items.map((c) => c.id),
    'the reading order holds',
  );
  for (const p of next) assert.ok(p.span >= 4, 'so does the least width');
  const measured = items.map((c) => ({ ...c, h: real.get(c.id).h, at: 6 }));
  assert.ok(emptyArea(measured, next) < emptyArea(measured, places) * 0.85);
  /* A second look at the same page changes nothing. */
  const again = new Map(next.map((p) => [p.id, { h: real.get(p.id).h, span: p.span }]));
  assert.equal(repack(items, next, again), null);
});

test('a card still loading keeps its estimate', () => {
  const items = cards([400, 400, 400]);
  const places = packRows(items);
  const loading = new Map(places.map((p) => [p.id, { h: 20, span: p.span }]));
  assert.equal(repack(items, places, loading), null);
});

test('the page is measured before it is painted, a fixed number of times, and never watched for size', () => {
  const src = code('src/components/sonar/AnswerGrid.jsx');
  assert.match(src, /useLayoutEffect/);
  assert.match(src, /reads\.current\.size >= MOST_READS/);
  assert.match(src, /clientWidth < WIDE/);
  assert.doesNotMatch(src, /ResizeObserver|requestAnimationFrame|setInterval|addEventListener/);
});
