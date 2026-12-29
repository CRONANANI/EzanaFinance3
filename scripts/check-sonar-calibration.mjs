/**
 * How sure Sonar is of what was asked, what it can establish, and what the measurements say (Phase VIII-B, Dec 29 2026).
 *   npm run test:sonar-calibration
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const at = (p) => import(`../src/lib/sonar/${p}.js`);
const read = (p) => readFileSync(p, 'utf8');
const json = (p) => JSON.parse(read(p));
const { readResearchIntent } = await at('semantic/research-intent');
const { interpretationOf, assumptionNote, INTERPRETATION } = await at('semantic/interpretation');
const { evidenceStates, evidenceNotes, pastDayAsked, EVIDENCE_STATES } = await at(
  'reasoning/evidence-state',
);
const { guardReport } = await at('finance/figure-contract');
const { HELDOUT_7 } = await at('engine/eval/routing/heldout-7');
const { SETS, measureSet } = await at('engine/eval/routing/sets');

const NVDA = { ticker: 'NVDA', name: 'NVIDIA' };
const ask = (q, ctx = { company: NVDA, companies: [NVDA] }) => readResearchIntent(q, ctx);
const state = (q, ctx) => interpretationOf(ask(q, ctx)).state;

test('six states, and only two of them count as sure', () => {
  assert.equal(Object.keys(INTERPRETATION).length, 6);
  assert.equal(state('What is the P/E ratio of NVIDIA and is it expensive?'), 'clear');
  assert.equal(state('Who owns NVIDIA and is it overvalued?'), 'several_compatible');
  assert.equal(state('How many NVIDIA shares are sold short?'), 'unsupported');
  assert.equal(state('What does free cash flow mean?', {}), 'clear');
  const r = ask('Is NVIDIA overvalued?');
  const x = interpretationOf({ ...r, resolution: { uncertainty: { kind: 'objective' } } });
  assert.deepEqual([x.state, x.confident], ['needs_clarification', false]);
  const two = interpretationOf({ ...r, resolution: { uncertainty: { kind: 'several' } } });
  assert.equal(two.state, 'competing');
  assert.match(assumptionNote(two), /^Read mainly as a question about valuation\./);
});

test('a guess says that it is one: a weak word, the turn before, or nobody named', () => {
  const carried = interpretationOf(
    ask('And the year before that?', {
      company: NVDA,
      companies: [NVDA],
      previous: { primary: 'valuation' },
    }),
  );
  assert.equal(carried.confident, false);
  const nobody = ask('How dependent are they on the Pentagon?', {});
  assert.equal(nobody.status, 'tentative');
  assert.ok(nobody.ambiguity);
  assert.equal(interpretationOf(nobody).confident, false);
  assert.equal(assumptionNote(interpretationOf(nobody), { ambiguity: true }), null);
});

test('a question about how something works needs no company, and gets no company’s method', () => {
  for (const q of [
    'Why do analysts look at backlog?',
    'How does a government contract turn into revenue?',
  ]) {
    const r = ask(q, {});
    assert.deepEqual([r.primary, r.ambiguity], [null, null], q);
  }
  /* The same words about a named company, or pointing at one, are not that. */
  assert.ok(ask('Why do analysts look at NVIDIA’s backlog?').primary);
  assert.ok(ask('Why do analysts like it?', {}).teaching === false);
});

test('missing data is named, and what only sounds like it is not', () => {
  const limit = (q) => ask(q).limits.map((l) => l.id);
  assert.deepEqual(limit('How crowded is the short trade in NVIDIA?'), ['short_interest']);
  assert.deepEqual(limit('According to ship tracking data, are NVIDIA imports falling?'), [
    'unlisted_dataset',
  ]);
  for (const q of [
    'Is NVIDIA short of cash?',
    'Using its quarterly figures, is NVIDIA getting more profitable?',
    'According to SEC data, what did NVIDIA earn?',
    'How do short term rates affect NVIDIA?',
    'What does NVIDIA disclose about its work with customers?',
  ])
    assert.deepEqual(limit(q), [], q);
});

const part = (state, acquisition = {}) => ({
  objective: 'ownership',
  label: 'Institutional ownership',
  state,
  acquisition: { read: [], empty: [], failed: [], ...acquisition },
});
test('nine evidence states, each for its own reason', () => {
  assert.equal(Object.keys(EVIDENCE_STATES).length, 9);
  const one = (p, more = {}) => evidenceStates({ parts: [p], ...more })[0].state;
  assert.equal(one(part('complete')), 'available');
  assert.equal(one(part('partial')), 'incomplete');
  assert.equal(one(part('unsupported')), 'unsupported_method');
  assert.equal(one(part('restricted_dataset')), 'restricted');
  assert.equal(one(part('unavailable_provider')), 'provider_down');
  assert.equal(one(part('unresolved', { empty: ['institutional_13f'] })), 'unavailable_evidence');
  assert.equal(one(part('unresolved'), { subject: false }), 'unresolved_entity');
  const limits = evidenceStates({
    limits: [
      { id: 'short_interest', label: 'short interest data' },
      { id: 'portfolio_simulation', label: 'simulation of a whole portfolio' },
    ],
  }).map((x) => x.state);
  assert.deepEqual(limits, ['unsupported_dataset', 'unsupported_method']);
  assert.match(
    evidenceNotes(evidenceStates({ parts: [part('unavailable_provider')] }))[0],
    /did not answer this time/,
  );
});

test('a dataset that starts after the day asked about is not used in its place', async () => {
  const { DATASETS } = await at('readiness/contracts');
  const d = DATASETS.find((x) => x.sources?.length);
  const [x] = evidenceStates({
    parts: [part('partial', { read: [d.sources[0]] })],
    readiness: [{ id: d.id, state: 'unsupported_period' }],
  });
  assert.equal(x.state, 'incompatible_period');
  const now = new Date('2026-12-29');
  assert.equal(pastDayAsked('What was unemployment in March 2009?', now), '2009-01-01');
  assert.equal(pastDayAsked('Has it grown since 2015?', now), '2015-01-01');
  assert.equal(pastDayAsked('What happens in 2030?', now), null);
  assert.equal(pastDayAsked('Is the 2020 Bronco selling?', now), null);
});

test('holdings filings are never left standing as evidence on shorts', () => {
  const evidence = [{ marker: 'S1', source: 'institutional_13f', text: '' }];
  const report = {
    keyFindings: [
      { id: 'a', explanation: 'Funds are shorting the stock.', markers: ['S1'] },
      { id: 'b', explanation: 'Funds added shares.', markers: ['S1'] },
    ],
  };
  const done = guardReport(report, { evidence });
  assert.deepEqual(
    done.map((d) => d.rule),
    ['holdings_as_shorts'],
  );
  assert.match(report.keyFindings[0].explanation, /list long positions only/);
  assert.equal(report.keyFindings[1].explanation, 'Funds added shares.');
});

test('the measurements: first run kept, set reclassified, no step back', () => {
  const first = json('docs/sonar/evaluation/routing-heldout-7-2026-12-29.json');
  assert.equal(
    createHash('sha256').update(JSON.stringify(HELDOUT_7)).digest('hex').slice(0, 16),
    first.questionsSha,
  );
  assert.deepEqual(first.unsupportedRecognised, { ok: 3, n: 8 });
  assert.equal(SETS.find((s) => s.id === 'heldout-7').use, 'regression');
  assert.equal(SETS.find((s) => s.id === 'heldout-5').use, 'locked');
  const before = json('docs/sonar/evaluation/baseline-routing-2026-12-29.json');
  for (const s of SETS) {
    const old = before.sets.find((x) => x.id === s.id);
    if (!old || s.use === 'locked') continue;
    const now = measureSet(s.cases);
    for (const k of ['primaryObjective', 'capability', 'entity', 'unsupportedRecognised'])
      assert.ok(now[k].ok >= old.rules[k].ok, `${s.id} ${k}`);
    /* The old file counted every wrong objective under this name. */
    assert.ok(now.wrongObjective.ok <= old.rules.confidentAndWrong.ok, `${s.id} wrong`);
  }
});

/* ── lessons, candidates and feedback ──────────────────────────────────── */

const { conflictsOf, fitsNow } = await at('learning/conflicts');
const { cleanAuthored } = await at('learning/author');
const { cleanReview, feedbackRow, FEEDBACK_CLASSES } = await at('learning/feedback-review');
const R = await at('learning/releases');
const { SNAPSHOT, COMBINED } = await at('learning/snapshot.generated');
const { inFiles, cleanMove } = await at('learning/moves');
const lesson = (id, over = {}) => ({
  id,
  version: 1,
  applies: { scenarios: ['C10'] },
  directives: {},
  ...over,
});

test('a permission to run lessons expires, and a suspended one never comes back by itself', async () => {
  const id = SNAPSHOT.lessons[0].id;
  const row = { lesson_id: id, version: SNAPSHOT.lessons[0].version, state: 'suspended' };
  const has = (now) => R.currentSnapshot({ now }).lessons.map((l) => l.id);
  const db = (answer) => ({
    from: () => ({ select: () => ({ limit: async () => answer }) }),
  });
  const t0 = 1_000_000_000_000;
  R.resetReleases();
  await R.refreshReleases(db({ data: [row], error: null }), { now: t0 });
  assert.ok(!has(t0).includes(id));
  assert.equal(has(t0).length, SNAPSHOT.lessons.length - 1);
  /* The table stops answering. The last permission holds for a while, still without the suspended lesson. */
  const later = t0 + 10 * 60_000;
  await R.refreshReleases(db({ data: null, error: { code: '57014' } }), { now: later });
  assert.equal(R.releaseFreshness({ now: later }).state, 'cached');
  assert.ok(!has(later).includes(id) && has(later).length > 0);
  const end = t0 + R.VALID_MS + 1;
  assert.equal(R.releaseFreshness({ now: end }).state, 'expired');
  assert.deepEqual(has(end), []);
  /* In production a table that seems to be missing is a permission that cannot be read. */
  const env = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = 'production';
  R.resetReleases();
  await R.refreshReleases(db({ data: null, error: { code: 'PGRST205' } }), { now: t0 });
  assert.deepEqual(has(t0), []);
  if (env == null) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = env;
  R.resetReleases();
});

test('an earlier version comes back only when it fits what the app has now', () => {
  const app = { scenarios: new Set(['C10']), domains: new Set(['industry']) };
  assert.deepEqual(fitsNow(lesson('a'), app), []);
  assert.deepEqual(
    fitsNow(lesson('a', { applies: { scenarios: ['Z99'], domains: ['gone'] } }), app),
    ['route Z99', 'domain gone'],
  );
  const old = lesson('les-son', { fits: false, lacks: ['route Z99'] });
  const snapshot = { version: 'x', lessons: [lesson('les-son', { version: 2 })], previous: [old] };
  assert.deepEqual(inFiles(snapshot, 'les-son', 1).gone, ['route Z99']);
  const c = cleanMove(
    { kind: 'release', id: 'les-son', version: 1, to: 'active', reason: 'Put the older one back' },
    { snapshot },
  );
  assert.match(c.error, /cannot be put back/);
  const run = R.inForce(snapshot, [{ lesson_id: 'les-son', version: 1, state: 'active' }]);
  assert.ok(!run.lessons.some((l) => l.version === 1), 'a row in the table cannot bring it back');
});

test('lessons that contradict each other stop the compile, and the set in force does not', () => {
  const say = (text) => ({ directives: { checklist: [text] } });
  const a = lesson('a', say('Name the share of revenue for each supplier stage'));
  const b = lesson('b', {
    directives: { guards: ['Do not name the share of revenue for each supplier stage'] },
  });
  assert.deepEqual(
    conflictsOf([a, b]).map((c) => [c.kind, c.level]),
    [['contradiction', 'conflict']],
  );
  assert.deepEqual(
    conflictsOf([a, lesson('c', say('Name the share of revenue for each supplier stage'))]).map(
      (c) => c.kind,
    ),
    ['duplicate'],
  );
  assert.deepEqual(
    conflictsOf([a, lesson('d', { ...b, id: 'd', applies: { scenarios: ['A01'] } })]),
    [],
  );
  const chart = (requires) => ({ directives: { chartHints: [{ family: 'bar', requires }] } });
  assert.equal(
    conflictsOf([lesson('e', chart('x')), lesson('f', chart('y'))])[0].kind,
    'presentation',
  );
  assert.equal(COMBINED.lessons, SNAPSHOT.lessons.length);
  assert.ok(COMBINED.benchmarks.length > 1 && COMBINED.benchmarks.every((x) => !x.worse.length));
  assert.ok(!COMBINED.conflicts.some((c) => c.level === 'conflict'));
});

const AUTHORED = {
  weakness: 'wrong_denominator',
  about: 'Share of revenue by agency',
  change: 'State the fiscal year of the revenue beside every share',
  risk: 'Longer evidence text',
  basis: 'calculation_error',
  reference: 'scripts/check-sonar-methods.mjs',
  reason: 'A share was shown without its year',
};
test('a reviewer can propose a weakness, with no counts and none of what is never learned', () => {
  const ok = cleanAuthored(AUTHORED);
  assert.equal(ok.row.id, 'authored-wrong-denominator-share-of-revenue-by-agency');
  assert.equal(ok.row.certainty, 'confirmed');
  assert.ok(
    !('observation_count' in ok.row) && !('readers' in ok.row) && ok.row.evaluation.checks.length,
  );
  const no = (over, re) => assert.match(cleanAuthored({ ...AUTHORED, ...over }).error, re);
  no({ basis: 'seen_by_users' }, /how it was found/);
  no({ change: 'Raise the spending limit for research runs' }, /never learned/);
  no({ reference: '' }, /test, document or case/);
  no({ about: 'someone@example.com asked' }, /personal details/);
  no({ weakness: 'restricted_by_plan' }, /weakness/);
});

test('feedback is sorted without its question, its reader or the note', () => {
  assert.equal(Object.keys(FEEDBACK_CLASSES).length, 8);
  const id = 'aaaaaaaa-0000-4000-8000-000000000001';
  assert.ok(cleanReview({ id, to: 'duplicate', reason: 'Same as the one before' }).ok);
  assert.ok(!cleanReview({ id, to: 'unreviewed', reason: 'Same as the one before' }).ok);
  assert.ok(!cleanReview({ id, to: 'duplicate', reason: 'short' }).ok);
  const row = feedbackRow({
    id,
    kind: 'incomplete',
    created_at: '2026-12-29T01:00:00Z',
    note: 'private words',
    user_id: 'u',
  });
  assert.ok(row.noted && !/private words|"u"/.test(JSON.stringify(row)));
});

/* ── a trial with a model, and questions by someone else ───────────────── */

const Shadow = await at('semantic/stage-c-shadow');
const { stageCReadiness } = await at('semantic/stage-c-readiness');
const { resolveIntent } = await at('semantic/resolve-intent');
const External = await at('engine/eval/routing/external');
const { cleanControl } = await at('model-controls');

test('shadow: the reader’s plan is the same with and without it, and the record holds no words', async () => {
  const q = 'Is NVIDIA a gamble ahead of itself, and why?';
  const r = ask(q);
  const reply = {
    primary: 'company_risk',
    secondary: ['valuation'],
    capabilities: ['corporate_risk'],
    entities: ['NVIDIA'],
    assumptions: ['ahead of itself'],
  };
  let calls = 0;
  const opts = (env) => ({
    env,
    tester: true,
    companies: [NVDA],
    call: async () => {
      calls += 1;
      return { answer: JSON.stringify(reply) };
    },
  });
  const off = await resolveIntent(
    q,
    { ...r, primary: null, secondary: [], objectives: [], status: 'unclear' },
    opts({}),
  );
  assert.equal(calls, 0);
  const quiet = await resolveIntent(
    q,
    { ...r, primary: null, secondary: [], objectives: [], status: 'unclear' },
    opts({ SONAR_MODEL_INTENT: 'shadow' }),
  );
  assert.equal(calls, 1);
  for (const k of ['primary', 'secondary', 'capabilities', 'status', 'limits'])
    assert.deepEqual(quiet[k], off[k], k);
  const rec = quiet.resolution.comparison;
  assert.deepEqual([rec.readings.model.primary, rec.judged], ['company_risk', 'not_judged']);
  assert.ok(!/nvidia|nvda|gamble|itself/i.test(JSON.stringify(quiet.resolution)));
  assert.equal(Shadow.judgeComparison(rec, null), 'not_judged');
  assert.equal(Shadow.judgeComparison(rec, { primary: ['company_risk'] }), 'better');
});

test('the trial needs every limit, and no small or home-made result promotes it', () => {
  const now = Date.parse('2026-12-29');
  const steps = Shadow.activationSteps(Shadow.PROPOSED, new Date(now));
  for (const s of steps) assert.ok(cleanControl(s, now).ok, JSON.stringify(s));
  assert.ok(steps.at(-1).enabled && !steps.slice(0, -1).some((s) => s.enabled));
  assert.ok(!cleanControl({ purpose: 'intent', ends_at: '2027-06-01' }, now).ok);
  assert.equal(stageCReadiness({}).running, false);
  const counts = (n) =>
    Object.fromEntries(
      Object.entries(Shadow.PROMOTION).map(([id, p]) => [id, { ok: p.up ? n : 0, n }]),
    );
  const good = { independent: true, counts: counts(400), p95Ms: 1500, costMicros: 900 };
  assert.equal(Shadow.promotionCase(good).ready, true);
  assert.equal(Shadow.promotionCase({ ...good, independent: false }).ready, false);
  assert.equal(Shadow.promotionCase({ ...good, counts: counts(30) }).ready, false);
  assert.equal(Shadow.promotionCase({ ...good, blockers: ['data_disclosed'] }).ready, false);
  const r = Shadow.range(36, 40);
  assert.ok(r.low < 0.8 && r.high > 0.95, 'forty questions say little');
});

test('questions by someone else: checked, frozen, and near copies left out', () => {
  const one = (i, over = {}) => ({
    q: `Unusual wording number ${i} about zinc smelters`,
    kind: 'clear',
    expect: ['fundamentals'],
    ...over,
  });
  const cases = [
    ...Array.from({ length: 70 }, (_, i) => one(i)),
    ...Array.from({ length: 10 }, (_, i) =>
      one(`c${i}`, { kind: 'compound', also: ['valuation'] }),
    ),
    ...Array.from({ length: 10 }, (_, i) =>
      one(`x${i}`, { kind: 'contextual', page: { ticker: 'NVDA' } }),
    ),
    ...Array.from({ length: 10 }, (_, i) =>
      one(`u${i}`, { kind: 'unsupported', limit: 'options' }),
    ),
    ...Array.from({ length: 8 }, (_, i) => one(`a${i}`, { kind: 'ambiguous', ask: true })),
    one('copy', { q: SETS[0].cases[0].q }),
  ];
  const set = { id: 'outside-1', author: 'A. Person', authorWroteRouting: false, cases };
  const c = External.checkExternal(set);
  assert.deepEqual(c.errors, []);
  assert.ok(c.left_out.some((d) => d.q === SETS[0].cases[0].q));
  assert.match(
    External.checkExternal({ ...set, authorWroteRouting: true }).errors[0],
    /authorWroteRouting/,
  );
  const bad = {
    ...set,
    cases: [...cases, one('z', { require: ['lobbying'], prohibit: ['lobbying'] })],
  };
  assert.match(External.checkExternal(bad).errors[0], /requires and prohibits/);
  assert.notEqual(External.fingerprint(bad), c.fingerprint);
});

test('written answers: a rule decides what it can, and an empty mark is not a pass', async () => {
  const { CRITERIA, answerManifest, scoreCriteria } = await at('engine/eval/answer-criteria');
  assert.equal(Object.keys(CRITERIA).length, 13);
  const kase = {
    question: 'Why did margins fall?',
    kind: 'research',
    supported: true,
    states: [],
    never: [],
  };
  const answer = {
    text: 'This report covers margins. Margin was 41% in 2025 [S1].',
    evidence: [{ id: 'S1', text: 'Margin was 41% in 2025.' }],
    citations: ['S1'],
    followUps: ['Why did margins fall?'],
  };
  const s = scoreCriteria(answer, kase, { alternatives: 0.5, directness: 1 });
  assert.deepEqual(
    s.directness,
    { score: 0, by: 'code' },
    'a person cannot lift what a rule found',
  );
  assert.deepEqual([s.numerical_accuracy.score, s.mechanism.score, s.follow_up.score], [1, 0, 0]);
  assert.deepEqual([s.alternatives, s.completeness.score], [{ score: 0.5, by: 'person' }, null]);
  const m = answerManifest();
  assert.equal(m.status, 'not_run');
  assert.ok(m.maxUsd >= m.estimateUsd && m.maxRequests > 0 && m.questions.length > 40);
});

/* ── finance, worked out by hand ───────────────────────────────────────── */

const Q = await at('universe/quarters');
const { lookThrough } = await at('portfolio/lookthrough');
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const at4 = (v) => ['2026-09-30', '2026-06-30', '2026-03-31'].map((end, i) => ({ end, v: v[i] }));

test('fourth quarter: the year less three quarters that belong to it, or nothing', () => {
  const y = [
    { end: '2026-12-31', v: 100 },
    { end: '2025-12-31', v: 90 },
  ];
  const [d] = Q.withFourthQuarter(y, at4([26, 25, 24]));
  assert.deepEqual([d.end, d.v, d.derived], ['2026-12-31', 25, true]);
  assert.match(d.from, /2026-12-31 less the quarters to 2026-03-31, 2026-06-30, 2026-09-30/);
  const made = (years, qs) => Q.withFourthQuarter(years, qs).some((x) => x.derived);
  assert.ok(!made(y, at4([26, 25, 24]).slice(0, 2)), 'a missing quarter');
  assert.ok(
    !made([y[0], { end: '2026-06-30', v: 40 }], at4([26, 25, 24])),
    'a changed fiscal year',
  );
  assert.ok(
    !made([{ ...y[0], v: 82 }, y[1]], at4([26, 25, 24])),
    'a year restated against old quarters',
  );
  assert.ok(!made(y, [{ end: '2026-12-30', v: 25 }, ...at4([26, 25, 24])]), 'one was filed');
});

test('market value: one share class of several is not the company', () => {
  const px = { close: 100, date: '2026-12-28' };
  const shares = { v: 50, end: '2026-10-20' };
  const now = Date.parse('2026-12-29');
  const eps = Q.impliedShares([{ end: '2026-09-30', v: 100 }], [{ end: '2026-09-30', v: 1 }]);
  assert.equal(eps, 100);
  assert.match(Q.marketValue(px, shares, now, eps).why, /leaves out a share class/);
  assert.match(Q.marketValue(px, { ...shares, v: 1500 }, now, eps).why, /does not match/);
  assert.equal(Q.marketValue(px, { ...shares, v: 98 }, now, eps).value, 9800);
  assert.equal(
    Q.impliedShares([{ end: '2026-09-30', v: 100 }], [{ end: '2026-09-30', v: 0.01 }]),
    null,
  );
});

test('multiples: a loss is said to be one and is not ranked, and the days are named', () => {
  const r = (ticker, profit, ps) => ({
    ticker,
    growth: 0.1,
    margin: 0.2,
    revenue: { value: 100, end: '2026-09-30' },
    profit: { value: profit, end: '2026-09-30' },
    loss: profit <= 0,
    cap: { value: ps * 100, date: '2026-12-28' },
    ps,
    pe: profit > 0 ? (ps * 100) / profit : null,
    dates: { price: '2026-12-28', results: ticker === 'AAA' ? '2026-09-30' : '2026-10-31' },
  });
  const s = Q.valuationStudy({
    universe: { label: 'Group' },
    quarters: [r('AAA', 10, 2), r('BBB', -5, 3)],
  });
  const pe = s.table.rows.map((x) => x.cells[1]);
  assert.deepEqual(
    pe.map((c) => c.text),
    ['Loss', '20x'],
  );
  assert.equal(pe[0].value, null);
  assert.ok(s.limits.some((l) => /BBB made a loss/.test(l)));
  assert.ok(s.limits.some((l) => /2026-09-30 to 2026-10-31/.test(l)));
  assert.ok(!/undervalued|bargain price|cheap/i.test(s.says));
});

test('look-through: one company held three ways is one exposure, and what was not opened stays apart', () => {
  const look = lookThrough({
    positions: [
      { ticker: 'GOOGL', name: 'Alphabet', value: 50 },
      { ticker: 'VOO', name: 'S&P 500 ETF', type: 'etf', value: 30 },
      { ticker: 'QQQ', name: 'Nasdaq-100 ETF', type: 'etf', value: 20 },
    ],
    funds: {
      VOO: {
        reportDate: '2026-09-30',
        rows: [
          { ticker: 'GOOGL', pct: 4, asset: 'EC' },
          { ticker: 'GOOG', pct: 2, asset: 'EC' },
          { ticker: null, name: 'Money market', pct: 4, asset: 'STIV' },
          { ticker: 'AAA', pct: 50, asset: 'EC' },
        ],
      },
      QQQ: { reportDate: '2026-08-31', rows: [{ ticker: 'GOOG', pct: 10, asset: 'EC' }] },
    },
  });
  const g = look.companies.find((c) => c.ticker === 'GOOGL');
  near(g.direct, 0.5);
  near(g.weight, 0.5 + 0.3 * 0.06 + 0.2 * 0.1);
  assert.deepEqual(g.through, [
    { fund: 'QQQ', weight: 0.02 },
    { fund: 'VOO', weight: 0.018 },
  ]);
  assert.deepEqual(g.classes, ['GOOG', 'GOOGL']);
  near(g.direct + g.through.reduce((s, x) => s + x.weight, 0), g.weight);
  const [v, q] = look.funds;
  assert.deepEqual([v.covered, v.cash, v.companies, v.unmodelled], [0.6, 0.04, 0.56, 0.4]);
  assert.deepEqual([q.covered, q.unmodelled], [0.1, 0.9]);
  near(look.notOpened, 0.3 * 0.4 + 0.2 * 0.9);
  assert.deepEqual(look.dates, ['2026-08-31', '2026-09-30']);
});

test('portfolio wording follows the reader, and its benchmark, period and risks do not', async () => {
  const P = await at('research-preferences');
  const d = P.portfolioDirective({ detail: 'brief', benchmark: 'industry', horizon: 'long' });
  assert.match(d, /Keep it short/);
  assert.ok(!/industry|next years/.test(d));
  assert.match(d, /Never leave out a limit/);
  assert.equal(P.portfolioDirective({ benchmark: 'industry' }), '');
  const { SYSTEM, synthesisInput } = await at('portfolio/synthesis');
  assert.match(SYSTEM, /a risk or a limit that changes the answer stays in it/);
  assert.ok(!/style = '[^']+'/.test(synthesisInput.toString()));
});

test('developments: a shape and a check, and nothing that runs', async () => {
  const D = await at('developments/contract');
  assert.equal(D.STATUS, 'not_running');
  const ok = {
    kind: 'guidance',
    subject: 'AAA',
    facts: { before: 1, after: 2, filed: '2026-12-01' },
    sources: [{ id: '8-K', date: '2026-12-01' }],
    knownOn: '2026-12-01',
  };
  assert.deepEqual(D.checkDevelopment(ok), []);
  assert.deepEqual(D.checkDevelopment({ ...ok, material: true }), [
    'materiality is not decided here',
  ]);
  assert.ok(
    D.checkDevelopment({
      ...ok,
      kind: 'exposure',
      facts: { before: 1, after: 2, asOf: 'x' },
    }).includes('no owner'),
  );
  assert.ok(!/fetch\(|from\('|rpc\(/.test(read('src/lib/sonar/developments/contract.js')));
  assert.ok(!JSON.parse(read('vercel.json')).crons.some((c) => /development/.test(c.path)));
});

/* ── SQL 22 on a local database ────────────────────────────────────────── */

const { startPg } = await import('./lib/pg-harness.mjs');
test('SQL 22: sorted feedback, authored candidates, a trial that ends, comparisons without a question', async (t) => {
  const pg = await startPg();
  if (!pg) return t.skip('no local Postgres');
  const block = (f, h) =>
    read(`docs/security/sql/${f}.md`)
      .split(`\n## ${h}\n`)[1]
      .split('\n## ')[0]
      .match(/```sql\n([\s\S]*?)```/)[1];
  const lit = (v) =>
    `'${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`;
  const no = (sql, re) => assert.throws(() => pg.sql(sql), re);
  const ME = 'aaaaaaaa-0000-4000-8000-000000000001';
  const F = 'bbbbbbbb-0000-4000-8000-000000000001';
  try {
    pg.sql(`insert into auth.users (id) values ('${ME}') on conflict do nothing;
      drop table if exists public.sonar_research_feedback, public.sonar_learning_audit cascade;
      create table if not exists public.sonar_research_runs (id uuid primary key, status text, report jsonb,
        user_id uuid, created_at timestamptz not null default now());`);
    pg.sql(read('supabase/migrations/20261213100000_sonar_learning_engine.sql'));
    pg.sql(`create table public.sonar_research_feedback (id uuid primary key, kind text not null, status text not null default 'pending_review'
      check (status in ('pending_review', 'accepted', 'rejected')), reviewed_by uuid, reviewed_at timestamptz);
      insert into public.sonar_research_feedback (id, kind) values ('${F}', 'incomplete');`);
    for (const f of [
      '9_SONAR_MODEL_USAGE',
      '11_SONAR_MODEL_USAGE_FORWARD',
      '21_LEARNING_LIFECYCLE',
    ])
      pg.sql(block(f, 'Run'));
    assert.equal(pg.sql(block('22_INTELLIGENCE_REVIEW', 'Before')), '0|0|t');
    pg.sql(block('22_INTELLIGENCE_REVIEW', 'Run'));
    pg.sql(block('22_INTELLIGENCE_REVIEW', 'Run'));
    assert.equal(pg.sql(block('22_INTELLIGENCE_REVIEW', 'Check')), '3|t|t|f|f|f|0');

    const sort = (to, why = 'Read against the source', by = ME) =>
      `select public.sonar_feedback_review('${F}', '${to}', ${by ? `'${by}'` : 'null'}, ${lit(why)})`;
    no(sort('confirmed_weakness', 'short'), /reviewer and a reason/);
    no(sort('confirmed_weakness', undefined, null), /reviewer and a reason/);
    no(sort('unreviewed'), /unknown class/);
    const st = () => pg.sql('select review_class || status from public.sonar_research_feedback');
    pg.sql(sort('suspected_weakness'));
    assert.equal(st(), 'suspected_weaknesspending_review');
    pg.sql(sort('confirmed_weakness'));
    assert.equal(st(), 'confirmed_weaknessaccepted');
    no(sort('confirmed_weakness'), /already is/);
    pg.sql(sort('source_limitation'));
    assert.equal(st(), 'source_limitationrejected');
    assert.equal(
      pg.sql(
        `select string_agg(to_state, ',' order by seq) from public.sonar_learning_audit where subject_type = 'feedback'`,
      ),
      'suspected_weakness,confirmed_weakness,source_limitation',
    );
    assert.equal(
      pg.sql('select count(*) from public.sonar_learning_candidates'),
      '0',
      'nothing becomes a candidate',
    );

    const { row, reason } = cleanAuthored(AUTHORED);
    const author = (r) =>
      `select public.sonar_learning_author(${lit(r)}::jsonb, '${ME}', ${lit(reason)})`;
    pg.sql(author({ ...row, observation_count: 50, readers: 9 }));
    assert.equal(
      pg.sql(
        'select state || origin || observation_count || readers from public.sonar_learning_candidates',
      ),
      'candidateauthored00',
      'counts sent along are not kept',
    );
    no(author(row), /duplicate key/);
    no(author({ ...row, id: 'wrong-denominator-x' }), /not an authored/);
    no(author({ ...row, id: 'authored-x', basis: null }), /origin_shape|violates/);
    no(`update public.sonar_learning_candidates set observation_count = 5`, /origin_shape/);
    pg.sql(
      `select public.sonar_learning_move('candidate', ${lit(row.id)}, null, 'draft', '${ME}', 'Worked on from the test')`,
    );

    const ask1 = (user = ME, key = 'a', exempt = true) =>
      pg.sql(
        `set role service_role; select coalesce(reason, 'ok') from public.reserve_sonar_model_attempt('${key.repeat(64)}', 1, 'intent', ${user ? `'${user}'` : 'null'}, null, null, 'p', 'm', 1000, 60, ${exempt})`,
      );
    const set = (p, s) =>
      pg.sql(`update public.sonar_model_controls set ${s} where purpose = '${p}'`);
    set('all', 'daily_cost_micros = 10000000');
    set('intent', 'enabled = true, daily_requests = 100, daily_cost_micros = 500000');
    assert.equal(ask1(), 'no_budget', 'no limit for one person and no end');
    set('intent', "user_daily = 1, ends_at = now() - interval '1 minute'");
    assert.equal(ask1(), 'ended');
    set('intent', "ends_at = now() + interval '7 days'");
    assert.equal(ask1(null), 'user', 'nobody known, nobody counted');
    assert.equal(ask1(), 'ok');
    assert.equal(ask1(ME, 'b'), 'user', 'a tester has a limit too');
    set('intent', 'enabled = false');
    assert.equal(ask1(ME, 'c'), 'disabled');

    pg.sql(
      `insert into public.sonar_intent_comparisons (day, record) values (current_date - 40, '{}')`,
    );
    pg.sql(`set role service_role; select public.sonar_intent_compare('{"a":1}', null, null)`);
    assert.equal(
      pg.sql('select count(*) || max(judged) from public.sonar_intent_comparisons'),
      '1not_judged',
    );
    no(`select public.sonar_intent_compare('{"a":1}', null, 'better')`, /violates check/);
    for (const role of ['anon', 'authenticated'])
      no(`set role ${role}; select * from public.sonar_intent_comparisons`, /permission denied/);
    no(`set role authenticated; ${sort('duplicate')}`, /permission denied/);
    no(
      `set role service_role; insert into public.sonar_intent_comparisons (record) values ('{}')`,
      /permission denied/,
    );
  } finally {
    pg.stop();
  }
});
