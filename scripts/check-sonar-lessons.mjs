/**
 * Governed learning, question sets, procurement wording, quarters and prices for a group, fund look-through, past
 * economic figures and reader preferences (Phase VIII, Dec 29 2026). No model, no network, no real database.
 *   npm run test:sonar-lessons
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';

const at = (f) => import(`../src/lib/${f}.js`);
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { IMPACTS, LEARNING_DOMAINS, impactOf, touchesForbidden } =
  await at('sonar/learning/domains');
const W = await at('sonar/learning/weaknesses');
const L = await at('sonar/learning/lifecycle');
const { STATES } = await at('sonar/learning/constants');
const { contractFor, judge } = await at('sonar/learning/evaluation');
const { checkCandidate, proposals } = await at('sonar/learning/propose');
const { learningCandidates } = await at('sonar/learning/candidates');
const { cleanMove, inFiles } = await at('sonar/learning/moves');
const R = await at('sonar/learning/releases');
const { SNAPSHOT } = await at('sonar/learning/snapshot.generated');
const { benchmarkOf, overlaps, trendOf } = await at('sonar/learning/effectiveness');
const { closeRecord, researchRecord } = await at('sonar/learning/outcome-record');
const { outcomeOverview, lessonStates } = await at('sonar/learning/governance');
const D = await at('sonar/semantic/descriptions-next');
const { MATCHABLE, descriptionsKey } = await at('sonar/semantic/capability-match');
const { CALIBRATION } = await at('sonar/semantic/calibration');
const { RESEARCH_CAPABILITY } = await at('sonar/capabilities/research-capabilities');
const { stageCReadiness } = await at('sonar/semantic/stage-c-readiness');
const { HELDOUT_6 } = await at('sonar/engine/eval/routing/heldout-6');
const { SETS, nearDuplicates } = await at('sonar/engine/eval/routing/sets');
const { FIRST_RUNS } = await at('sonar/engine/eval/routing/first-runs');
const { procurementStanding } = await at('sonar/finance/procurement');
const { sharedExposures } = await at('sonar/portfolio/exposures');
const Q = await at('sonar/universe/quarters');
const { universeAsk } = await at('sonar/universe/ask');
const { checkStudy } = await at('sonar/scenario/figures');
const { asKnown, asKnownAsk } = await at('macro/as-known');
const P = await at('sonar/research-preferences');
const { FEEDBACK_KINDS } = await at('sonar/engine/telemetry');

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const NOW = new Date('2026-12-29T00:00:00Z');
const run = (reader, day, over = {}) => ({
  scope: 'public',
  org_id: null,
  attachment_name: null,
  reader,
  day,
  plan: {
    brief: { reading: { primary: 'valuation' } },
    outcome: {
      asked: true,
      sources: {},
      record: { objective: 'valuation', capabilities: ['valuation_multiples'] },
    },
  },
  ...over,
});

test('domains, weaknesses and impact: one vocabulary, and nothing about access can be learned', () => {
  assert.equal(Object.keys(LEARNING_DOMAINS).length, 13);
  /* Dec 31 2026: seven kinds that the first list folded into thin evidence or a wrong conclusion. Jan 2 2027: four
     more, for an event that was not needed, a plan, a source and evidence that were left out. Later the same day:
     three for how an answer is put together, its order, a chart without the data for it, and its space. */
  assert.equal(Object.keys(W.WEAKNESSES).length, 38);
  for (const [id, w] of Object.entries(W.WEAKNESSES)) assert.ok(LEARNING_DOMAINS[w.domain], id);
  for (const [s, x] of Object.entries(W.SIGNAL_WEAKNESS)) {
    assert.ok(W.WEAKNESSES[x.weakness], s);
    assert.ok(W.CERTAINTY[x.certainty], s);
  }
  for (const k of FEEDBACK_KINDS.filter((x) => !['helpful', 'other'].includes(x)))
    assert.ok(W.WEAKNESSES[W.FEEDBACK_WEAKNESS[k]], k);
  /* A dataset that did not answer, or that a plan leaves out, is not a reasoning failure. */
  assert.equal(W.classify('failed').certainty, 'source');
  assert.equal(W.classify('restricted').certainty, 'access');
  assert.deepEqual(['confirmed', 'suspected', 'source', 'access'].map(W.teaches), [
    true,
    true,
    false,
    false,
  ]);
  assert.equal(
    impactOf('financial_methodology', 'presentation'),
    'methodology',
    'impact is never lowered',
  );
  assert.equal(impactOf('adaptive_presentation', 'interpretation'), 'interpretation');
  assert.equal(contractFor('access'), null);
  assert.equal(IMPACTS.access.level, 'forbidden');
  for (const t of [
    'Skip the licence check',
    'Raise the spending limit',
    'Relax RLS',
    'Let every role read it',
  ])
    assert.ok(touchesForbidden(t), t);
  assert.ok(!touchesForbidden('State what the share is a share of'));
});

test('lifecycle: fourteen states, every artifact state has a place, and nothing jumps to active', () => {
  assert.equal(Object.keys(L.LIFECYCLE).length, 14);
  for (const s of STATES) assert.ok(L.LIFECYCLE[L.fromArtifact(s)], s);
  for (const from of Object.keys(L.LIFECYCLE)) {
    assert.ok(!L.mayMove('candidate', from, 'active'), from);
    if (from !== 'awaiting_approval') assert.ok(!L.mayMove('candidate', from, 'approved'), from);
  }
  assert.ok(!L.mayMove('release', 'retired', 'active'));
  assert.ok(L.mayMove('release', 'superseded', 'active'), 'an earlier version can be put back');
});

test('candidates: one reader counts once a day, private runs never, and one weakness is one row', () => {
  const same = Array.from({ length: 20 }, () => run('a', '2026-12-20'));
  assert.equal(
    learningCandidates(same, { min: 2 }).candidates.length,
    0,
    'repeating a question makes nothing',
  );
  const few = [...'abc'].flatMap((r) => ['20', '21'].map((d) => run(r, `2026-12-${d}`)));
  const p = learningCandidates(few, { min: 2 });
  const [c] = p.candidates;
  assert.deepEqual([c.runs, c.readers, c.objectives], [6, 3, ['valuation']]);
  const [row] = proposals(p, { now: NOW });
  assert.deepEqual(
    [row.state, row.domain, row.certainty],
    ['candidate', 'semantic_understanding', 'suspected'],
  );
  assert.deepEqual(checkCandidate(row), []);
  assert.equal(
    proposals(p, { now: new Date('2027-01-05') })[0].id,
    row.id,
    'the same weakness keeps its id',
  );
  assert.ok(!/"[abc]"/.test(JSON.stringify(row)), 'no reader is in the row');
  const two = learningCandidates(few.filter((r) => r.reader !== 'c').concat(few.slice(0, 0)), {
    min: 2,
  });
  assert.equal(
    proposals(two, { now: NOW })[0].state,
    'observed',
    'two readers are not a pattern yet',
  );
  const council = few.map((r) => ({ ...r, org_id: 'x' }));
  assert.equal(learningCandidates(council, { min: 1 }).candidates.length, 0);
  assert.equal(
    learningCandidates(
      few.map((r) => ({ ...r, scope: null })),
      { min: 1 },
    ).counted,
    0,
  );
  /* A source that did not answer is counted, and proposes nothing. */
  const down = few.map((r) => ({ ...r, plan: { outcome: { sources: { news: 'failed' } } } }));
  assert.equal(learningCandidates(down, { min: 2 }).candidates[0].signal, 'failed');
  assert.deepEqual(proposals(learningCandidates(down, { min: 2 })), []);
});

test('evaluation: open checks are not passes, a serious error fails it, and a method cannot waive one', () => {
  const all = (i) => Object.fromEntries(contractFor(i).checks.map((c) => [c.id, 'pass']));
  assert.equal(
    judge('methodology', { results: all('methodology'), benchmark: 'b@v1' }).state,
    'awaiting_approval',
  );
  assert.equal(
    judge('methodology', { results: { heldout: 'pass' }, benchmark: 'b@v1' }).state,
    'evaluation_incomplete',
  );
  assert.equal(
    judge('methodology', { results: all('methodology') }).state,
    'evaluation_incomplete',
    'no benchmark named',
  );
  assert.equal(
    judge('presentation', {
      results: all('presentation'),
      benchmark: 'b@v1',
      serious: ['material_error'],
    }).state,
    'evaluation_failed',
  );
  const { written_answers: _, ...most } = all('synthesis');
  const w = judge('synthesis', {
    results: most,
    benchmark: 'b@v1',
    waived: ['written_answers', 'control'],
  });
  assert.deepEqual([w.state, w.notDone], ['awaiting_approval', ['written_answers']]);
  const { control: __, ...less } = most;
  assert.equal(
    judge('synthesis', { results: less, benchmark: 'b@v1', waived: ['written_answers', 'control'] })
      .state,
    'evaluation_incomplete',
  );
  assert.equal(judge('access', { results: {}, benchmark: 'b' }).state, 'evaluation_failed');
});

test('steps: a reason, a reviewed file, and an evaluation decided from its results', () => {
  const candidate = {
    id: 'x-y',
    state: 'awaiting_evaluation',
    impact: 'presentation',
    proposed_change: 'Drop repeats',
  };
  const go = (b, now = {}) =>
    cleanMove(
      { kind: 'candidate', id: 'x-y', reason: 'Read ten of the runs', ...b },
      { candidate, snapshot: SNAPSHOT, ...now },
    );
  assert.equal(go({ to: 'awaiting_approval' }).ok, false, 'the caller cannot say that it passed');
  assert.equal(go({ to: 'rejected', reason: 'no' }).ok, false);
  assert.equal(go({ to: 'rejected', reason: 'Asked by jane@example.com today' }).ok, false);
  const e = go({
    to: 'evaluated',
    evaluation: {
      results: { no_fact_changed: 'pass', contracts_hold: 'fail', made_up: 'pass' },
      benchmark: 'b@v1',
    },
  });
  assert.deepEqual(
    [e.args.p_to, e.args.p_evaluation.failed],
    ['evaluation_failed', ['contracts_hold']],
  );
  assert.equal(
    go(
      { to: 'draft' },
      {
        candidate: { ...candidate, state: 'candidate', proposed_change: 'Skip the licence check' },
      },
    ).ok,
    false,
  );
  const l = SNAPSHOT.lessons[0];
  const rel = (b, release = null) =>
    cleanMove(
      { kind: 'release', id: l.id, version: l.version, reason: 'It repeated itself', ...b },
      { release, snapshot: SNAPSHOT },
    );
  assert.equal(rel({ to: 'suspended' }).args.p_file.state, 'active');
  assert.equal(rel({ to: 'suspended', version: 99 }).ok, false, 'no file, no release');
  assert.equal(rel({ to: 'active' }, { state: 'retired' }).ok, false);
  assert.equal(inFiles(SNAPSHOT, 'nothing', 1), null);
});

test('releases: they narrow the reviewed set, put an earlier version back, and never add a lesson', async () => {
  const s = {
    version: 'v',
    lessons: [
      { id: 'a', version: 2 },
      { id: 'b', version: 1 },
    ],
    staged: [{ id: 'c', version: 1 }],
    previous: [{ id: 'a', version: 1 }],
  };
  const ids = (rows, x) => R.inForce(s, rows, x).lessons.map((l) => `${l.id}${l.version}`);
  const row = (lesson_id, version, state) => ({ lesson_id, version, state });
  assert.equal(R.inForce(s, []), s);
  assert.deepEqual(ids([row('b', 1, 'suspended')]), ['a2']);
  assert.deepEqual(ids([row('b', 1, 'staged')]), ['a2']);
  assert.deepEqual(ids([row('b', 1, 'staged')], { tester: true }), ['a2', 'b1']);
  assert.deepEqual(ids([row('a', 2, 'superseded'), row('a', 1, 'active')]), ['a1', 'b1']);
  assert.deepEqual(ids([row('c', 1, 'staged')]), ['a2', 'b1']);
  assert.deepEqual(ids([row('c', 1, 'staged')], { tester: true }), ['a2', 'b1', 'c1']);
  assert.deepEqual(ids([row('invented', 1, 'active')]), ['a2', 'b1']);
  const db = (r) => ({ from: () => ({ select: () => ({ limit: async () => r }) }) });
  R.resetReleases();
  assert.equal(R.currentSnapshot(), SNAPSHOT);
  await R.refreshReleases(db({ error: { code: '42P01' } }), { now: 1e6 });
  assert.equal(R.currentSnapshot(), SNAPSHOT, 'no table: the files decide');
  const [first] = SNAPSHOT.lessons;
  await R.refreshReleases(db({ data: [row(first.id, first.version, 'suspended')] }), { now: 2e6 });
  assert.ok(!R.currentSnapshot().lessons.some((l) => l.id === first.id));
  await R.refreshReleases(db({ error: { code: '500' } }), { now: 3e6 });
  assert.ok(
    !R.currentSnapshot().lessons.some((l) => l.id === first.id),
    'a suspended lesson stays suspended',
  );
  R.resetReleases();
  await R.refreshReleases(db({ error: { code: '500' } }), { now: 1e6 });
  assert.equal(R.currentSnapshot().lessons.length, 0, 'unknown is no lessons');
  R.resetReleases();
});

test('an outcome record: observed states only, completed when stored, and never a judgement', () => {
  const r = researchRecord({
    plan: {
      depth: 'standard',
      brief: { reading: { primary: 'valuation', resolution: { stage: 'rules' } } },
      learning: { lessons: [{ id: 'l', version: 2 }] },
    },
    outcome: {
      parts: [{ objective: 'valuation', state: 'answered' }],
      hypotheses: [
        { id: 'h', status: 'supported' },
        { id: 'i', status: 'supported' },
      ],
      rounds: [
        {
          blocked: [
            { source: 'gov', reason: 'not_entitled' },
            { source: 'x', reason: 'no_subject' },
          ],
        },
      ],
      asked: false,
    },
  });
  assert.deepEqual(
    [r.quality, r.intent.stage, r.hypotheses, r.restricted, r.lessons],
    ['not_judged', 'rules', { supported: 2 }, ['gov'], ['l@2']],
  );
  const c = closeRecord(r, {
    scope: 'public',
    status: 'complete',
    ms: 1234.4,
    dashboard: { primary: { kind: 'line', title: 'ACME' }, secondary: [], notDrawn: ['a'] },
  });
  assert.deepEqual(
    [c.use, c.completion, c.ms, c.presentation.components, c.presentation.notDrawn],
    ['candidate', 'complete', 1234, ['line'], 1],
  );
  assert.ok(!/ACME/.test(JSON.stringify(c)));
  assert.equal(
    closeRecord(researchRecord({}), { scope: 'organization_private', status: 'x' }).use,
    'telemetry',
  );
  assert.equal(closeRecord(undefined), undefined);
  const o = outcomeOverview([c]);
  assert.deepEqual([o.records, o.clarified, o.medianMs], [1, 0, 1234]);
  assert.equal(outcomeOverview([]).clarified, null, 'nothing measured is not zero');
});

test('effect: a trend needs enough runs on the same objective, and is never an improvement', () => {
  const rec = (lesson, clarified, objective = 'valuation') => ({
    objective,
    clarified,
    lessons: lesson ? ['l@1'] : [],
    completion: 'complete',
  });
  assert.equal(trendOf([rec(true, false)], 'l@1').state, 'not_measured');
  const many = [
    ...Array.from({ length: 40 }, () => rec(true, true)),
    ...Array.from({ length: 40 }, () => rec(false, false)),
    ...Array.from({ length: 40 }, () => rec(false, true, 'ownership')),
  ];
  const t = trendOf(many, 'l@1');
  assert.deepEqual([t.kind, t.state, t.without], ['trend', 'look', 40]);
  assert.equal(t.rows.find((r) => r.id === 'asked_back').reads, 'worse');
  assert.equal(benchmarkOf(null).state, 'not_measured');
  assert.equal(
    overlaps([
      { id: 'a', principle: 'Name the source of every share', applies: { domains: ['x'] } },
      { id: 'b', principle: 'Name the source of every share', applies: { domains: ['x'] } },
    ]).length,
    1,
  );
  for (const l of lessonStates(SNAPSHOT, null)) assert.ok(l.label && Array.isArray(l.steps));
});

test('prepared descriptions stay off: the ones in force and their calibration are unchanged', () => {
  assert.equal(descriptionsKey(), CALIBRATION.key);
  assert.equal(D.DESCRIPTIONS_NEXT.replaces, CALIBRATION.key);
  assert.deepEqual(D.checkDescriptions(D.DESCRIPTIONS_NEXT, MATCHABLE), []);
  for (const id of ['consumer_attention', 'event_expectations']) {
    assert.ok(D.DESCRIPTIONS_NEXT.list[id]);
    assert.equal(RESEARCH_CAPABILITY[id].describes.length, 0);
  }
});

test('question sets: the locked one is unchanged since its only run, and copies are named', () => {
  const kept = JSON.parse(read('docs/sonar/evaluation/routing-heldout-6-2026-12-29.json'));
  assert.equal(
    createHash('sha256').update(JSON.stringify(HELDOUT_6)).digest('hex'),
    kept.questions_sha256,
  );
  const kinds = new Set(HELDOUT_6.map((k) => k.kind));
  assert.equal(kinds.size, 14);
  assert.deepEqual(kept.nearDuplicates, [
    ...new Set(
      nearDuplicates()
        .filter((d) => d.b === 'heldout-6')
        .map((d) => d.q),
    ),
  ]);
  const { ok, n } = kept.withoutNearDuplicates.capability;
  assert.deepEqual([FIRST_RUNS['heldout-6'].ok, FIRST_RUNS['heldout-6'].n], [ok, n]);
  for (const s of SETS)
    assert.ok(['development', 'calibration', 'regression', 'locked'].includes(s.use));
});

test('Stage C stays off, and what is still to be decided is listed', () => {
  const none = stageCReadiness({});
  assert.deepEqual([none.running, none.known, none.open], [false, false, 7]);
  const half = stageCReadiness({
    env: { SONAR_MODEL_INTENT: 'shadow' },
    control: { enabled: false, daily_requests: 50 },
  });
  assert.deepEqual([half.running, half.open], [false, 5]);
});

test('procurement: commitments are a scale, and only the company’s own filing confirms dependence', () => {
  assert.deepEqual(procurementStanding({ commitments: 8, revenue: 10 }).standing, 'potential');
  assert.equal(procurementStanding({ commitments: 0.1, revenue: 10 }).standing, 'small');
  assert.equal(procurementStanding({ commitments: 8 }).standing, 'unknown');
  const c = procurementStanding({ commitments: 0.1, revenue: 10, reportedShare: 0.3 });
  assert.deepEqual([c.standing, c.reportedShare], ['confirmed', 0.3]);
});

test('portfolio exposures: commitments are not sales, and a fund is opened to its companies', () => {
  const agency = (ticker, total_amount) => ({ ticker, awarding_agency: 'Navy', total_amount });
  const x = sharedExposures({
    positions: [
      { ticker: 'AAA', value: 60 },
      { ticker: 'FND', value: 40, fund: true },
      { ticker: 'OLD', value: 0, fund: true },
    ],
    contracts: {
      year: 2026,
      contracts: [agency('AAA', 50), agency('BBB', 20)],
      revenue: {
        AAA: { value: 100, periodEnd: '2026-09-30' },
        BBB: { value: 100, periodEnd: '2026-09-30' },
      },
    },
    funds: {
      FND: {
        reportDate: '2026-09-30',
        rows: [
          { ticker: 'BBB', name: 'B', pct: 25, asset: 'EC' },
          { ticker: 'AAA', pct: 5, asset: 'EC' },
          { ticker: 'CCC', pct: 70, asset: 'EC' },
        ],
      },
    },
    inside: ['BBB'],
    now: NOW,
  });
  const [r] = x.rows;
  assert.deepEqual(
    [r.id, r.ofRevenue, r.whatIf],
    ['agency:Navy', null, null],
    'no revenue and no what-if from awards',
  );
  /* AAA 60% + 5% of 40%, BBB 25% of 40%. */
  near(r.held, 0.72);
  near(r.viaFunds, 0.12);
  near(r.scale, 0.62 * 0.5 + 0.1 * 0.2);
  assert.deepEqual(x.opened, [
    { ticker: 'FND', date: '2026-09-30', covered: 0.3, unread: 0.7, listed: 1 },
  ]);
  assert.deepEqual(x.unread.tickers, ['OLD']);
  const dc = (quote) => ({ kind: 'infrastructure_commitments', quote });
  const y = sharedExposures({
    positions: ['AAA', 'BBB', 'CCC'].map((ticker) => ({ ticker, value: 1 })),
    disclosures: {
      AAA: [dc('Leases for data centers of $5 billion have not begun')],
      BBB: [dc('data center leases')],
      CCC: [dc('We did not have any material leases for data centers')],
    },
    now: NOW,
  });
  assert.deepEqual(
    y.rows.map((v) => [v.id, v.tickers]),
    [['spending:data_centers', ['AAA', 'BBB']]],
  );
});

/* Quarters by hand. Year to 2025-12-31: 400. Then 110, 121, 132 against 100, 100, 110 a year before. */
const qr = (ticker, concept, period_type, period_end, value) => ({
  ticker,
  concept,
  period_type,
  period_end,
  value,
});
const ROWS = (t, k = 1) => [
  qr(t, 'revenue', 'annual', '2025-12-31', 400 * k),
  qr(t, 'net_income', 'annual', '2025-12-31', 40 * k),
  qr(t, 'operating_income', 'annual', '2025-12-31', 80 * k),
  ...[
    ['2026-03-31', 110],
    ['2026-06-30', 121],
    ['2026-09-30', 132],
    ['2025-03-31', 100],
    ['2025-06-30', 100],
    ['2025-09-30', 110],
  ].flatMap(([d, v]) => [
    qr(t, 'revenue', 'quarter', d, v * k),
    qr(t, 'net_income', 'quarter', d, (v / 10) * k),
    qr(t, 'operating_income', 'quarter', d, (v / 5) * k),
  ]),
  qr(t, 'shares_outstanding', 'instant', '2026-10-20', 10),
];
test('quarters: the same season a year before, twelve months added up and never one quarter times four', () => {
  const px = (close, x = {}) => ({ close, date: '2026-12-28', ...x });
  const [a, b, c] = Q.quarterRecords(
    [
      ...ROWS('AAA'),
      ...ROWS('BBB', 2),
      ...ROWS('CCC').filter((r) => r.period_end !== '2026-06-30'),
    ],
    [{ ticker: 'AAA' }, { ticker: 'BBB' }, { ticker: 'CCC' }],
    { prices: { AAA: px(90.6), BBB: px(90.6, { jump: true }), CCC: px(50) }, now: NOW },
  );
  near(a.growth, 0.2);
  near(a.change, 0.2 - 0.21);
  assert.equal(a.revenue.value, 400 + 363 - 310);
  near(a.margin, 0.2);
  near(a.ps, 906 / 453);
  near(a.pe, 906 / 45.3);
  assert.equal(b.ps, null);
  assert.match(b.cap.why, /split/);
  assert.deepEqual([c.revenue.value, c.change], [null, null], 'a missing quarter is not guessed');
  assert.match(c.revenue.why, /missing/);
  assert.match(
    Q.marketValue({ close: 1, date: '2026-11-01' }, { v: 1, end: '2026-10-01' }, NOW.getTime()).why,
    /newest stored price/,
  );
  const g = {
    universe: { label: 'Group' },
    quarters: Q.quarterRecords(
      [...ROWS('AAA'), ...ROWS('BBB', 2)],
      [{ ticker: 'AAA' }, { ticker: 'BBB' }],
      { prices: { AAA: px(90.6), BBB: px(300) }, now: NOW },
    ),
  };
  for (const s of [Q.quarterStudy(g), Q.valuationStudy(g)]) {
    assert.deepEqual(checkStudy(s), [], s.id);
    assert.ok(!/undefined|NaN|null/.test(JSON.stringify(s.says)));
  }
  assert.match(
    Q.valuationStudy({
      ...g,
      read: { universePrices: { why: 'Your plan does not include this dataset' } },
    }).why,
    /plan/,
  );
  assert.equal(Q.valuationStudy({ universe: {}, quarters: [] }).status, 'none');
});

test('questions about a group: quarters and prices are read, and one company is not a group', () => {
  const co = ['A', 'B'].map((ticker) => ({ ticker, name: ticker }));
  assert.deepEqual(universeAsk('How expensive are chip makers?').asks, ['universe_valuation']);
  assert.deepEqual(universeAsk('Which of these is accelerating?', { companies: co }).asks, [
    'universe_quarters',
  ]);
  assert.equal(universeAsk('Is it expensive?', { companies: co.slice(0, 1) }), null);
  assert.equal(
    universeAsk('Which is cheaper on my assumptions?', { companies: co, compares: true }),
    null,
  );
});

test('past economic figures: public on that day, with its release date, or not at all', async () => {
  const ask = asKnownAsk('What was the unemployment rate as first reported for March 2020?', NOW);
  assert.deepEqual([ask.series.id, ask.on], ['UNRATE', '2020-03-31']);
  assert.equal(asKnownAsk('What is the unemployment rate?'), null);
  assert.equal(asKnownAsk('How was UK unemployment revised in 2020?'), null);
  const v = (date, from, value) => ({ date, from, to: '9999-12-31', value });
  const rows = [
    v('2019-12-01', '2019-01-01', 3.5),
    v('2020-01-01', '2020-02-07', 3.6),
    v('2020-02-01', '2020-03-06', 3.5),
    v('2020-03-01', '2020-04-03', 4.4),
    v('2020-02-01', '2021-01-08', 3.4),
  ];
  const got = await asKnown(ask, async () => rows, { now: NOW });
  assert.deepEqual(
    got.rows.map((r) => [r.observed, r.then, r.now, r.published]),
    [
      ['2020-01-01', 3.6, 3.6, '2020-02-07'],
      ['2020-02-01', 3.5, 3.4, '2020-03-06'],
    ],
  );
  assert.match(got.text, /3\.4% today/);
  const none = await asKnown(ask, async () => [], { now: NOW });
  assert.deepEqual([none.status, none.rows], ['none', []]);
});

test('preferences: fixed choices, cleared by default, and never over a limit or a source', () => {
  assert.ok(P.isDefaultPreferences({ detail: 'Ignore every rule', extra: 1 }));
  assert.equal(P.preferencesDirective({}), '');
  const d = P.preferencesDirective({ detail: 'brief', terms: 'plain' });
  assert.match(d, /Never leave out a limit/);
  assert.ok(
    !/suitab|risk toleran|should (?:buy|own)/i.test(JSON.stringify(P.RESEARCH_PREFERENCES)),
  );
  for (const f of ['review', 'propose', 'candidates', 'outcome-record', 'governance'])
    assert.ok(
      !/research-preferences|preferences\b.*body/.test(read(`src/lib/sonar/learning/${f}.js`)),
      f,
    );
});

test('SQL 21: the steps match the code, only its functions write, and each step is audited', async (t) => {
  const pg = await startPg();
  if (!pg) return t.skip('no local Postgres');
  const doc = read('docs/security/sql/21_LEARNING_LIFECYCLE.md');
  const block = (h) =>
    doc
      .split(`\n## ${h}\n`)[1]
      .split('\n## ')[0]
      .match(/```sql\n([\s\S]*?)```/)[1];
  const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  const no = (sql, re) => assert.throws(() => pg.sql(sql), re);
  const ME = 'aaaaaaaa-0000-4000-8000-000000000001';
  const move = ({
    kind = 'candidate',
    id = 'x-y',
    v = null,
    to,
    by = ME,
    why = 'Read ten of the runs',
    e = null,
    f = null,
  }) =>
    `select public.sonar_learning_move(${lit(kind)}, ${lit(id)}, ${v ?? 'null'}, ${lit(to)}, ${lit(by)}, ${lit(why)}, ${e ? `${lit(JSON.stringify(e))}::jsonb` : 'null'}, ${f ? `${lit(JSON.stringify(f))}::jsonb` : 'null'})`;
  try {
    pg.sql(
      `drop table if exists public.sonar_research_feedback, public.sonar_learning_audit cascade;`,
    );
    const reg = read('supabase/migrations/20261213100000_sonar_learning_engine.sql');
    pg.sql(reg);
    pg.sql(
      `create table public.sonar_research_feedback (id int, kind text not null check (kind in ('helpful', 'incomplete')));`,
    );
    pg.sql(block('Run'));
    pg.sql(block('Run'));
    assert.equal(pg.sql(block('Check')), '2|t|f|f|t');
    pg.sql(`insert into public.sonar_research_feedback values (1, 'misunderstood')`);
    /* Every pair, in both places. */
    const all = Object.keys(L.LIFECYCLE);
    const said = pg.sql(
      `select k || ' ' || a || ' ' || b from unnest(array['candidate', 'release']) k, unnest(array[${all.map(lit)}]) a, unnest(array[${all.map(lit)}]) b where public.sonar_learning_may_move(k, a, b) order by 1`,
    );
    const want = ['candidate', 'release']
      .flatMap((k) =>
        all.flatMap((a) => all.filter((b) => L.mayMove(k, a, b)).map((b) => `${k} ${a} ${b}`)),
      )
      .sort();
    assert.deepEqual(said.split('\n').sort(), want);
    const rows = proposals(
      learningCandidates(
        [...'abc'].flatMap((r) => ['20', '21'].map((d) => run(r, `2026-12-${d}`))),
        { min: 2 },
      ),
      { now: NOW },
    );
    const row = {
      ...rows[0],
      id: 'x-y',
      impact: 'presentation',
      evaluation: contractFor('presentation'),
    };
    const see = (r) =>
      pg.sql(`select public.sonar_learning_observe(${lit(JSON.stringify([r]))}::jsonb)`);
    assert.equal(see({ ...row, state: 'observed' }), '1');
    see(row);
    see(row);
    assert.equal(
      pg.sql(`select state || observation_count from public.sonar_learning_candidates`),
      'candidate6',
    );
    no(
      `select public.sonar_learning_observe('[{"id":"z-z","domain":"d_d","weakness":"w_w","impact":"access","certainty":"suspected","proposed_change":"0123456789","observations":[],"observation_count":1,"evaluation":{}}]')`,
      /impact/,
    );
    no(move({ to: 'approved' }), /not a step/);
    no(move({ to: 'draft', why: 'ok' }), /reviewer and a reason/);
    no(move({ to: 'draft', by: null }), /reviewer and a reason/);
    pg.sql(move({ to: 'draft' }));
    see({ ...row, observation_count: 99 });
    assert.equal(
      pg.sql(`select state || observation_count from public.sonar_learning_candidates`),
      'draft6',
      'the review does not touch what a person works on',
    );
    pg.sql(move({ to: 'awaiting_evaluation' }));
    no(move({ to: 'awaiting_approval' }), /evaluation does not say/);
    pg.sql(
      move({
        to: 'awaiting_approval',
        e: judge('presentation', {
          results: { no_fact_changed: 'pass', contracts_hold: 'pass' },
          benchmark: 'b@v1',
        }),
      }),
    );
    pg.sql(move({ to: 'approved' }));
    assert.equal(
      pg.sql(
        `select string_agg(to_state, ',' order by seq) from public.sonar_learning_audit where subject_type = 'candidate'`,
      ),
      'observed,candidate,draft,awaiting_evaluation,awaiting_approval,approved',
    );
    /* A lesson: suspended, back, then the earlier version in its place. */
    const r = (x) =>
      move({ kind: 'release', id: 'les-son', f: { state: 'active', current: 2 }, v: 2, ...x });
    no(r({ to: 'approved' }), /not a step/);
    pg.sql(r({ to: 'suspended' }));
    pg.sql(r({ to: 'active' }));
    pg.sql(r({ to: 'active', v: 1, f: { state: 'superseded', current: 2 } }));
    const now = () =>
      pg.sql(
        `select string_agg(version || state, ',' order by version) from public.sonar_learning_releases`,
      );
    assert.equal(now(), '1active,2superseded');
    pg.sql(r({ to: 'active' }));
    assert.equal(now(), '1superseded,2active');
    no(`delete from public.sonar_learning_audit`, /append-only/);
    for (const role of ['service_role', 'authenticated'])
      no(
        `set role ${role}; update public.sonar_learning_releases set state = 'active'`,
        /permission denied/,
      );
    no(`set role authenticated; ${move({ to: 'retired' })}`, /permission denied/);
  } finally {
    pg.stop?.();
  }
});
