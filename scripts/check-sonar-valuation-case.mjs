/**
 * Whether a company is worth its price, from the name in the question to the page (Jan 1 2027).
 * Companies and figures here are made up, except the worked example the arithmetic is checked against.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  median,
  positiveMultiple,
  reverseRevenueScale,
  runCashMargin,
  runResidualIncome,
} from '../src/lib/sonar/finmodel/cash-margin.js';
import {
  readGaps,
  valuationScope,
  valuationStudies,
} from '../src/lib/sonar/scenario/valuation-case.js';
import { checkStudy } from '../src/lib/sonar/scenario/figures.js';
import { forwardAsk, withValuation } from '../src/lib/sonar/scenario/ask.js';
import { forwardItems, forwardLines, runForward } from '../src/lib/sonar/scenario/run.js';
import {
  asksAboutCompany,
  asksProductPrice,
  chooseIssuer,
  coreName,
  displayName,
  issuerCandidates,
  unlistedName,
} from '../src/lib/sonar/entities/issuer.js';
import { inReadingOrder, pageRegions, regionsOf } from '../src/lib/sonar/dashboard/skeleton.js';
import { composeDashboard, validateDashboardSpec } from '../src/lib/sonar/dashboard/compose.js';
import { panelComponents } from '../src/lib/sonar/presentation/panel-components.js';
import { researchDashboard } from '../src/lib/sonar/presentation/answer-dashboard.js';
import { boardPanels } from '../src/lib/sonar/presentation/board-panels.js';
import { viewFromResearch } from '../src/lib/sonar/companion/view.js';
import { outcomeOf } from '../src/lib/sonar/engine/provider.js';
import { CHECKS, shapeOf } from '../src/lib/sonar/valuation/provider-check.js';
import {
  FEATURE_VERSION,
  ensureGroupIsolation,
  featuresOf,
  fitIntentCandidate,
  normalizeVector,
  scoreIntentCandidate,
} from '../src/lib/sonar/semantic/intent-candidate.js';
import { record } from './sonar-intent-candidate.mjs';

const near = (a, b, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

/* ── the arithmetic, against the worked example of the brief ───────────── */

const CASES = {
  bear: {
    revenue: [100, 130, 156, 179, 197, 213, 228, 242, 254, 267],
    fcffMargin: [-0.05, 0.03, 0.08, 0.12, 0.15, 0.16, 0.17, 0.18, 0.18, 0.18],
    wacc: 0.13,
    terminalGrowth: 0.025,
    equityBridge: 200,
  },
  base: {
    revenue: [140, 195, 253.5, 304.2, 349.83, 391.81, 430.99, 465.47, 498.05, 527.93],
    fcffMargin: [0.02, 0.08, 0.13, 0.18, 0.21, 0.23, 0.25, 0.25, 0.25, 0.25],
    wacc: 0.11,
    terminalGrowth: 0.03,
    equityBridge: 200,
  },
  bull: {
    revenue: [180, 260, 351, 456.3, 570.38, 684.46, 787.13, 881.59, 969.75, 1047.33],
    fcffMargin: [0.05, 0.12, 0.2, 0.25, 0.28, 0.3, 0.32, 0.32, 0.32, 0.32],
    wacc: 0.1,
    terminalGrowth: 0.035,
    equityBridge: 200,
  },
};

test('a cash margin model gives the worked example', () => {
  for (const [id, explicit, terminal, ev, equity] of [
    ['bear', 115, 138, 253, 453],
    ['base', 365, 598, 963, 1163],
    ['bull', 901, 2057, 2959, 3159],
  ]) {
    const r = runCashMargin(CASES[id]);
    near(r.explicitPV, explicit, 1);
    near(r.terminalPV, terminal, 1);
    near(r.enterpriseValue, ev, 1);
    near(r.equityValue, equity, 1);
  }
  for (const [wacc, row] of [
    [0.09, [1424, 1491, 1569, 1661, 1771]],
    [0.11, [1091, 1125, 1163, 1206, 1255]],
    [0.13, [885, 904, 925, 948, 973]],
  ])
    row.forEach((v, i) =>
      near(
        runCashMargin({ ...CASES.base, wacc, terminalGrowth: 0.02 + i * 0.005 }).equityValue,
        v,
        1,
      ),
    );
  const back = reverseRevenueScale(CASES.base, 1980);
  near(back.scale, 1.848, 0.002);
  near(back.requiredRevenue[1], 360, 1);
  near(back.requiredRevenue[9], 976, 1);
  near(positiveMultiple(1980, 35.282), 56.1, 0.05);
});

test('a model that means nothing says why and gives no figure', () => {
  const bad = (x) => assert.ok(runCashMargin({ ...CASES.base, ...x }).error);
  bad({ wacc: 0.03 });
  bad({ wacc: 0.02 });
  bad({ fcffMargin: CASES.base.fcffMargin.map(() => -0.1) });
  bad({ revenue: [1, 2] });
  bad({ revenue: CASES.base.revenue.map(() => 0) });
  assert.equal(runCashMargin({ ...CASES.base, equityBridge: null }).equityValue, null);
  assert.equal(reverseRevenueScale({ ...CASES.base, equityBridge: null }, 1980), null);
  assert.equal(reverseRevenueScale(CASES.base, 100), null);
  for (const d of [0, -3, null, NaN]) assert.equal(positiveMultiple(10, d), null);
  assert.equal(median([3, null, 1, 2]), 2);
  assert.equal(median([]), null);
});

test('a bank is its book value and what it earns above its cost of equity', () => {
  const same = runResidualIncome({ book: 100, roe: [0.1, 0.1], costOfEquity: 0.1, bookGrowth: 0 });
  near(same.equityValue, 100, 1e-9);
  const more = runResidualIncome({ book: 100, roe: [0.15], costOfEquity: 0.1, bookGrowth: 0 });
  near(more.equityValue, 100 + 5 / 1.1, 1e-9);
  const lasting = runResidualIncome({
    book: 100,
    roe: [0.15],
    costOfEquity: 0.1,
    bookGrowth: 0,
    lasts: 0.5,
  });
  near(lasting.equityValue, 100 + 5 / 1.1 + 2.5 / 0.6 / 1.1, 1e-9);
  assert.ok(runResidualIncome({ book: -1, roe: [0.1], costOfEquity: 0.1, bookGrowth: 0 }).error);
});

/* ── the studies ───────────────────────────────────────────────────────── */

const peer = (ticker, ps, pe, evEbitda, operatingMargin) => ({
  ticker,
  name: ticker,
  ps,
  pe,
  evEbitda,
  operatingMargin,
  revenueGrowth: 0.2,
  beta: 1.2,
});
const inputs = (x = {}) => ({
  ticker: 'NEWC',
  name: 'Newco',
  sector: 'Technology',
  industry: 'Software - Infrastructure',
  currency: 'USD',
  priceCurrency: 'USD',
  price: 50,
  marketCap: 100e9,
  marketCapAsOf: '2026-12-30',
  ttm: {
    period: '2026-09-30',
    revenue: 5e9,
    operatingIncome: -1e9,
    netIncome: -1.2e9,
    ebitda: -0.8e9,
  },
  revenueGrowth: 0.9,
  quarters: [],
  cash: 8e9,
  debt: 2e9,
  minority: null,
  balanceAsOf: '2026-09-30',
  bookEquity: 9e9,
  beta: null,
  riskFree: 0.04,
  riskFreeAsOf: '2026-12-30',
  estimates: [
    { end: '2027-12-31', revenue: 12e9 },
    { end: '2028-12-31', revenue: 18e9 },
  ],
  peers: [
    peer('AAA', 20, 60, 40, 0.25),
    peer('BBB', 12, null, null, -0.1),
    peer('CCC', 8, 30, 20, 0.2),
    peer('DDD', 10, 35, 22, 0.3),
  ],
  outcomes: {},
  ...x,
});
const ids = (a) => a.map((s) => s.id);
const study = (a, id) => a.find((s) => s.id === id);
const run = (x, question = 'Is Newco overvalued?', more = {}) =>
  valuationStudies({ inputs: inputs(x), ticker: 'NEWC', question, ...more });

test('a new company that makes a loss gets every method that fits it', () => {
  const s = run();
  assert.deepEqual(ids(s), [
    'valuation_now',
    'valuation_range',
    'valuation_cases',
    'valuation_grid',
    'valuation_needs',
    'valuation_peer_bars',
    'valuation_peers',
  ]);
  for (const x of s) assert.deepEqual(checkStudy(x), [], x.id);
  assert.doesNotMatch(JSON.stringify(s), /NaN|Infinity|undefined/);
  const now = study(s, 'valuation_now');
  assert.ok(!now.facts.some((f) => f.id === 'pe'), 'no price to earnings on a loss');
  assert.match(now.limits.join(' '), /made a loss/);
  /* 100 less 6 of net cash, over 5 of revenue. */
  assert.equal(now.facts.find((f) => f.id === 'sales_multiple').text, '18.8x');
  const values = study(s, 'valuation_range').bars.rows;
  assert.ok(values[0].on && values[0].key === 'market');
  const [bear, base, bull] = values.slice(1, 4).map((r) => r.value);
  assert.ok(bear < base && base < bull);
  const grid = study(s, 'valuation_grid').matrix;
  assert.equal(grid.cells.flat().filter((c) => c.base).length, 1);
  assert.match(
    JSON.stringify(study(s, 'valuation_cases').assumptions),
    /Illustration, not a forecast/,
  );
});

test('what was not read is said, and nothing is put in its place', () => {
  const noBridge = run({ debt: null });
  assert.match(study(noBridge, 'valuation_range').limits.join(' '), /no value to shareholders/i);
  assert.ok(!study(noBridge, 'valuation_cases').table.rows.some((r) => r.id === 'equity'));
  assert.ok(!study(noBridge, 'valuation_needs'), 'no market value of the same kind to solve for');
  const rate = run({
    ttm: null,
    quarters: [{ end: '2026-09-30', revenue: 2e9, operatingIncome: 1 }],
  });
  assert.match(JSON.stringify(rate), /latest quarter times four/);
  const money = run({ currency: 'EUR' });
  assert.match(study(money, 'valuation_range').why, /EUR.*USD/);
  const noRevenue = run({ ttm: null, quarters: [], marketCap: null });
  assert.equal(study(noRevenue, 'valuation_range').status, 'none');
  assert.deepEqual(ids(valuationStudies({ inputs: null, ticker: 'NEWC' })), ['valuation_range']);
  const filed = valuationStudies({
    inputs: inputs({ ttm: null }),
    ticker: 'NEWC',
    question: 'overvalued?',
    base: {
      revenue: 4e9,
      operatingIncome: null,
      netIncome: null,
      period: { end: '2026-06-30', label: 'four quarters to 2026-06-30' },
    },
  });
  assert.match(JSON.stringify(study(filed, 'valuation_now').facts), /\$4 billion/);
});

test('the base case reaches the revenue analysts expect, however fast that is', () => {
  const s = run({
    estimates: [
      { end: '2027-12-31', revenue: 30e9 },
      { end: '2028-12-31', revenue: 60e9 },
    ],
  });
  const last = study(s, 'valuation_cases').table.rows.find((r) => r.id === 'revenue').cells[1].text;
  assert.match(last, /billion|trillion/);
  assert.ok(/trillion/.test(last) || Number(last.replace(/[^\d.]/g, '')) > 60, last);
  assert.match(study(s, 'valuation_cases').table.rows[0].cells[1].text, /^500/);
});

test('a balance sheet from before the listing says so, and a short record still has its growth', () => {
  const s = run({
    listed: '2026-11-19',
    revenueGrowth: null,
    quarters: [
      { end: '2026-09-30', revenue: 3e9, operatingIncome: 0 },
      { end: '2025-09-30', revenue: 1e9, operatingIncome: 0 },
    ],
  });
  const now = study(s, 'valuation_now');
  assert.match(now.limits.join(' '), /before the shares were listed on Nov 19, 2026/);
  assert.equal(now.facts.find((f) => f.id === 'growth').label, 'Revenue growth, latest quarter');
  assert.equal(now.facts.find((f) => f.id === 'growth').value, 2);
});

test('the method fits the kind of company', () => {
  const bank = run({
    industry: 'Banks - Diversified',
    ttm: { period: '2026-09-30', revenue: 30e9, operatingIncome: 9e9, netIncome: 7e9 },
    bookEquity: 50e9,
    beta: 1.1,
  });
  assert.match(study(bank, 'valuation_range').method, /Book value/);
  assert.ok(!study(bank, 'valuation_now').facts.some((f) => f.id === 'ev_ebitda'));
  const trust = run({ industry: 'REIT - Industrial' });
  assert.match(study(trust, 'valuation_range').why, /funds from operations/);
  const unlisted = valuationStudies({ ticker: null, unlisted: 'Privateco' });
  assert.equal(unlisted[0].status, 'none');
  assert.match(unlisted[0].why, /Privateco/);
  assert.deepEqual(checkStudy(unlisted[0]), []);
});

test('a question about one multiple is not answered with a model', () => {
  assert.equal(valuationScope('What is Costco’s P/E?'), 'multiples');
  assert.equal(valuationScope('What is the latest valuation?'), 'multiples');
  assert.equal(valuationScope('Build a DCF for Walmart'), 'model');
  for (const q of [
    'Is it overvalued?',
    'Am I paying up for Costco?',
    'Would a value investor touch it?',
  ])
    assert.equal(valuationScope(q), 'full', q);
  assert.ok(!ids(run({}, 'What is its P/E?')).includes('valuation_range'));
  assert.ok(!ids(run({}, 'Build a DCF for it')).includes('valuation_peers'));
});

test('a passing failure, a limit of the data and an empty record are told apart', () => {
  const g = readGaps({
    'income-statement': 'timeout',
    'analyst-estimates': 'plan',
    'historical-market-capitalization': 'empty',
    'balance-sheet-statement': 'ok',
  }).join(' ');
  assert.match(g, /this time: quarterly results/);
  assert.match(g, /Not part of Ezana’s data for this company: analysts’ estimates/);
  assert.match(g, /No record yet for this company: past market values/);
  assert.deepEqual(readGaps({}), []);
  for (const [status, data, want] of [
    [200, [{}], 'ok'],
    [200, [], 'empty'],
    [404, null, 'empty'],
    [401, null, 'key'],
    [402, null, 'plan'],
    [403, null, 'plan'],
    [429, null, 'limited'],
    [503, null, 'upstream'],
    [200, 'page', 'malformed'],
    [200, { 'Error Message': 'Limit Reach' }, 'limited'],
  ])
    assert.equal(outcomeOf(status, data), want, `${status}`);
  assert.ok(
    CHECKS.length > 10 && CHECKS.every((c) => c.path && !/apikey/i.test(JSON.stringify(c))),
  );
  assert.equal(shapeOf([{ date: '2026-01-02' }, { date: '2026-03-02' }]).newest, '2026-03-02');
});

/* ── which company ─────────────────────────────────────────────────────── */

const REGISTER = [
  ['Newco, PBC', 'NEWC', '1'],
  ['Strategy Inc', 'STRC', '4'],
  ['Strategy Inc', 'MSTR', '4'],
  ['TARGET CORP', 'TGT', '5'],
  ['Target Hospitality Corp.', 'TH', '6'],
  ['Newcomer Brands Inc', 'NCB', '7'],
  ['FAIR ISAAC CORP', 'FICO', '8'],
].map(([entity_name, ticker, cik]) => ({ entity_name, ticker, cik }));
const pick = (q) => chooseIssuer(issuerCandidates(q), REGISTER)?.ticker ?? null;

test('a company only the register knows is found by its name or ticker, and never guessed', () => {
  for (const [q, want] of [
    ['is newco overvalued?', 'NEWC'],
    ['Is Newco’s valuation fair?', 'NEWC'],
    ['what do you think of strategy (mstr)', 'MSTR'],
    ['What moved NEWC today?', 'NEWC'],
    ['Is Target overvalued?', 'TGT'],
    ['What is a fair value and a good price target?', null],
    ['is unknownco overvalued', null],
  ])
    assert.equal(pick(q), want, q);
  assert.equal(unlistedName(issuerCandidates('Is Unknownco overvalued?')), 'Unknownco');
  for (const q of [
    'Are tech stocks overvalued?',
    'Is the S&P 500 overvalued?',
    'is bitcoin overvalued',
  ])
    assert.equal(unlistedName(issuerCandidates(q)), null, q);
  assert.equal(coreName('Newco, PBC'), 'newco');
  assert.equal(displayName('WALMART INC'), 'Walmart');
});

test('what a product costs is not what a company is worth', () => {
  for (const q of ['Is Claude Pro overpriced?', 'Is the Costco membership worth it?'])
    assert.ok(asksProductPrice(q) && !asksAboutCompany(q), q);
  for (const q of [
    'Is Netflix stock expensive?',
    'Is Newco overpriced?',
    'Is Apple’s premium valuation worth paying?',
  ])
    assert.ok(!asksProductPrice(q), q);
});

/* ── the answer ────────────────────────────────────────────────────────── */

const ask = (q) => withValuation(forwardAsk(q, { company: 'NEWC' }), true);

test('every wording of a valuation question runs the same methods', () => {
  for (const q of [
    'Is Newco overpriced?',
    'Is Newco worth its market cap?',
    'Am I paying up for Newco?',
  ])
    assert.ok(ask(q).asks.includes('valuation_case'), q);
  const own = ask('What is priced in for Newco?');
  assert.equal(own.asks[0], 'reverse_dcf');
  assert.ok(own.asks.includes('valuation_case') && own.asks.length <= 3);
  assert.equal(withValuation(null, false), null);
});

const forward = (q = 'Is Newco overvalued?', x = {}) =>
  runForward(ask(q), {
    panels: {},
    worth: { inputs: inputs(x) },
    ticker: 'NEWC',
    name: 'Newco',
    question: q,
  });

test('the writer gets the figures, the gaps and no licence to refuse or advise', () => {
  const f = forward();
  assert.equal(f.problems.length, 0);
  const text = forwardItems(f)
    .map((i) => i.text)
    .join(' ');
  assert.match(text, /Market value \$100 billion/);
  assert.match(text, /Base case, model \$/);
  const lines = forwardLines(f).join(' ');
  assert.match(lines, /Do not say that it cannot be assessed/);
  assert.match(lines, /Do not say to buy or sell/);
  for (const s of f.studies) assert.ok(s.sources.includes('estimates'), s.id);
  /* A method that found nothing is not shown beside one that did. */
  const g = forward('What is priced in for Newco?');
  assert.ok(!g.studies.some((s) => s.id === 'reverse_dcf' && s.status === 'none'));
  assert.ok(g.studies.some((s) => s.id === 'valuation_needs'));
});

const state = () => ({
  status: 'done',
  panels: { forward: forward() },
  plan: {
    runId: 'r1',
    plan: { brief: { intent: 'valuation' } },
    spec: {
      question: 'Is Newco overvalued?',
      subject: { kind: 'company', id: 'NEWC', label: 'Newco' },
    },
  },
  run: { runId: 'r1', headline: 'Priced above the base case', summary: 'It is.' },
  report: { keyFindings: [] },
  analysis: {},
});

test('the widget and the page draw the same components from one result', () => {
  const v = viewFromResearch(state());
  const d = researchDashboard(v);
  assert.equal(d.primary.id, 'valuation_range');
  assert.equal(d.kpis.of, 'valuation_now');
  const page = boardPanels(state());
  assert.equal(page[0].id, 'valuation_now');
  const inWidget = new Set([d.primary, ...d.secondary].map((c) => c.id));
  for (const c of page.slice(1)) assert.ok(inWidget.has(c.id), c.id);
  const p = panelComponents({ forward: forward() }, ['valuation'], { ticker: 'NEWC' });
  assert.ok(p.forward.every((c) => c.type !== 'kpis'));
});

/* ── one order for every page ──────────────────────────────────────────── */

test('every page is read in the same order, whatever it is about', () => {
  const cards = [
    { id: 'exec', type: 'desk_summary' },
    { id: 'limits', type: 'methodology' },
    { id: 'f', type: 'findings' },
    { id: 'snap', type: 'ranking_snapshot' },
    { id: 'a', type: 'visual' },
    { id: 'b', type: 'answer_panel' },
  ];
  assert.deepEqual(
    inReadingOrder(cards).map((c) => c.id),
    ['exec', 'a', 'snap', 'b', 'f', 'limits'],
  );
  assert.equal(regionsOf(cards).get('a'), 'primary');
  const bySection = regionsOf([
    { id: 'exec', section: 'answer' },
    { id: 'x', section: 'charts' },
  ]);
  assert.equal(bySection.get('x'), 'primary');
});

test('a part with nothing in it has no heading and no link', () => {
  const cells = [
    { id: 'exec', region: 'answer' },
    { id: 'limits', region: 'evidence' },
  ];
  assert.deepEqual(
    pageRegions({ cells }).map((r) => r.id),
    ['answer', 'evidence'],
  );
  assert.deepEqual(
    pageRegions({ cells, metrics: true, followup: true }).map((r) => r.id),
    ['answer', 'metrics', 'evidence', 'followup'],
  );
  const frame = readFileSync('src/components/sonar/SonarAnswerFrame.jsx', 'utf8');
  assert.match(frame, /document\.getElementById\(s\.id\)\)\s*\n?\s*\.map\(\(s\) => s\.id\)/);
});

test('the composer keeps to those parts and the answer to the question leads its row', () => {
  const spec = composeDashboard({
    question: 'Is Newco overvalued?',
    candidates: [
      { id: 'strip', type: 'sources' },
      { id: 'findings', type: 'findings' },
      ...['valuation_range', 'valuation_cases', 'valuation_grid'].map((id) => ({
        id: `panel:${id}`,
        type: 'answer_panel',
        leads: true,
      })),
      { id: 'exec', type: 'desk_summary' },
    ],
  });
  assert.deepEqual(validateDashboardSpec(spec), { ok: true, errors: [] });
  assert.deepEqual(
    spec.cards.map((c) => c.region),
    ['answer', 'primary', 'supporting', 'supporting', 'interpretation', 'evidence'],
  );
  assert.equal(spec.cards[1].id, 'panel:valuation_range');
  /* Jan 2 2027, the owner's layout directive: cards share a row by what they hold,
     in every part of the page (layout.js). The one that answers the question is never the narrow one. */
  assert.ok(spec.cards[1].span.wide >= 7);
});

/* ── the trained candidate, which stays off ────────────────────────────── */

test('the candidate learns only from reviewed questions kept apart from its tests', () => {
  const row = (vector, labels, groupId, approved = true) => ({ vector, labels, groupId, approved });
  const rows = [row([1, 0], ['a'], 'g1'), row([0, 1], [], 'g2')];
  const opts = { featureVersion: 'f1', modelVersion: 'm1' };
  const m = fitIntentCandidate(rows, ['a'], opts);
  const s = (v) => scoreIntentCandidate(m, v, 'f1').a;
  assert.ok(s([1, 0]) > 0.7 && s([0, 1]) < 0.3);
  assert.throws(() => fitIntentCandidate([row([1, 0], ['a'], 'g', false), rows[1]], ['a'], opts));
  assert.throws(() => fitIntentCandidate([rows[0]], ['a'], opts), /positive and negative/);
  assert.throws(() => scoreIntentCandidate(m, [1, 0], 'f2'), /mismatch/);
  assert.throws(() => normalizeVector([1, NaN]));
  assert.throws(() => normalizeVector([0, 0]));
  assert.throws(() => ensureGroupIsolation(rows, [row([1, 1], [], 'g1')]), /leakage/);
  assert.equal(
    featuresOf('Is it overvalued?').length,
    Number(FEATURE_VERSION.split('-').at(-1)) + 1,
  );
});

test('the stored candidate can be made again, and nothing that answers a question uses it', () => {
  const file = 'sonar-learning/candidates/2027-01-01-research-intent.json';
  const kept = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(kept, JSON.parse(JSON.stringify(record())));
  assert.equal(kept.status, 'candidate');
  assert.equal(kept.activated, false);
  assert.match(kept.data.independent, /Not measured/);
  const walk = (d) =>
    readdirSync(d).flatMap((f) => {
      const p = path.join(d, f);
      return statSync(p).isDirectory() ? walk(p) : /\.jsx?$/.test(p) ? [p] : [];
    });
  for (const p of walk('src'))
    if (!p.endsWith('intent-candidate.js'))
      assert.doesNotMatch(
        readFileSync(p, 'utf8'),
        /intent-candidate|sonar-learning\/candidates/,
        p,
      );
});
