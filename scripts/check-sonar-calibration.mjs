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
