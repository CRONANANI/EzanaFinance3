/**
 * Compose auto-configuration validation regression (Nov 30 2026).
 *
 * A Financial Screen auto-configured from "Which semiconductor companies have operating
 * margins above 25% and increasing institutional ownership breadth?" showed READY and was
 * still blocked with "write the instruction in a few words". Root cause: the screen has no
 * relationship choices, so makeAnalysis gives it relation 'other' (a fallback) with an empty
 * `custom`, and the 6.7 blocker (893124e) read that fallback as a reader-chosen "Other"
 * instruction left blank. The instruction is now checked on its effective value
 * (registry.js instructionIssue), and row status and blockers come from the same check.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-compose-validation.mjs
 *
 * Deterministic, no network, no model call.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const I = await import('../src/lib/sonar/composer/intents.js');
const R = await import('../src/lib/sonar/composer/registry.js');
const B = await import('../src/lib/sonar/composer/blockers.js');
const AC = await import('../src/lib/sonar/answer-contract.js');

const SEMIS =
  'Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth?';
const screenOf = (q) =>
  I.inferComposition(q).attachments.find((a) => a.capability === 'financial-screen');
/* READY in the row is status 'supported'; submit runs only when there is no blocker. */
const agree = (items) => {
  const blockers = B.composeBlockers(items);
  for (const a of items)
    if (a.status === 'supported')
      assert.ok(
        !blockers.some((b) => b.startsWith(R.CAPABILITIES[a.capability].label)),
        `${a.capability} shows READY but is blocked: ${blockers.join(' ')}`,
      );
  return blockers;
};

test('1-2. the semiconductor screen is auto-configured, READY and runnable as is', () => {
  const s = screenOf(SEMIS);
  assert.ok(s, 'Financial Screen selected');
  assert.equal(s.origin, 'auto');
  assert.equal(s.relation, 'other', 'the fallback relation the screen gets');
  assert.equal(s.custom, '');
  assert.equal(s.status, 'supported');
  assert.match(String(s.params.sector || ''), /semiconductor/i);
  const metrics = (s.params.filters || []).map((f) => `${f.metric}${f.op}${f.value ?? ''}`);
  assert.ok(metrics.includes('margin>25'), metrics.join(', '));
  assert.ok(
    metrics.some((m) => /breadth/.test(m)),
    metrics.join(', '),
  );
  assert.equal(R.instructionIssue(s), null);
  assert.deepEqual(agree([s]), []);
  const sug = AC.composeSuggestion(SEMIS);
  assert.match(sug.subject, /semiconductor/i);
  assert.match(sug.instruction, /operating margin above 25%/i);
});

test('3. after the reader edits the instruction, it is validated on what they typed', () => {
  const s = screenOf(SEMIS);
  const edited = R.validateAttachment({
    ...s,
    relation: 'other',
    custom: 'only US-listed companies',
  });
  assert.equal(edited.status, 'supported');
  assert.deepEqual(agree([edited]), []);
  const cleared = R.validateAttachment({ ...s, relation: 'other', custom: '' });
  assert.equal(cleared.status, 'supported', 'an optional extra instruction is not required');
  const junk = R.validateAttachment({ ...s, relation: 'other', custom: 'x' });
  assert.equal(junk.status, 'validation_error', 'nonsense typed text still blocks');
  const bl = agree([junk]);
  assert.equal(bl.length, 1);
  assert.match(bl[0], /^Financial Screen: Write the instruction in a few words/);
});

test('4. "Find companies with operating margins above 20%" never blocks on the instruction', () => {
  /* No universe is named, so Compose attaches nothing and the question runs as research. */
  const { attachments } = I.inferComposition('Find companies with operating margins above 20%.');
  for (const a of attachments) assert.equal(R.instructionIssue(a), null);
  assert.deepEqual(agree(attachments), []);
});

test('5. "Find companies with declining institutional ownership" never blocks on the instruction', () => {
  const { attachments } = I.inferComposition(
    'Find companies with declining institutional ownership.',
  );
  for (const a of attachments) {
    assert.equal(R.instructionIssue(a), null);
    /* It waits for a subject (conditional): not READY, and not a blocker either. */
    assert.notEqual(a.status, 'supported');
  }
  assert.deepEqual(agree(attachments), []);
});

test('6. an added country restriction is kept and passes', () => {
  const s = screenOf(SEMIS);
  const v = R.validateAttachment({
    ...s,
    relation: 'other',
    custom: 'only companies listed in Canada',
  });
  assert.equal(v.status, 'supported');
  assert.equal(v.custom, 'only companies listed in Canada');
  assert.equal(R.relationText(v), 'only companies listed in Canada');
});

test('7. an invalid numeric threshold is still a blocking validation error', () => {
  const s = screenOf(SEMIS);
  for (const bad of ['abc', '', null, Number.NaN]) {
    const filters = s.params.filters.map((f) => (f.metric === 'margin' ? { ...f, value: bad } : f));
    const v = R.validateAttachment({ ...s, params: { ...s.params, filters } });
    assert.equal(v.status, 'validation_error', String(bad));
    assert.match(B.composeBlockers([v])[0], /threshold for margin must be a number/);
  }
  const op = R.validateAttachment({
    ...s,
    params: { ...s.params, filters: [{ metric: 'margin', op: 'between', value: 25 }] },
  });
  assert.equal(op.status, 'validation_error', 'unsupported operation');
  const nom = R.validateAttachment({
    ...s,
    params: { ...s.params, filters: [{ op: '>', value: 25 }] },
  });
  assert.equal(nom.status, 'validation_error', 'missing metric');
});

test('8. genuinely missing required information still stops the run', () => {
  /* A screen with no universe is conditional: it asks for one, and does not run. */
  const v = R.validateAttachment({ ...R.makeAnalysis('financial-screen'), params: {} });
  assert.equal(v.status, 'conditional');
  assert.match(v.issues[0].message, /Name a sector or the companies to screen/);
  /* An analysis with relationship choices where the reader picked "Other" and wrote nothing
     is incomplete, and its row says so (not READY). */
  const fa = R.makeAnalysis('fundamental-analysis', {
    subject: { text: 'Berkshire Hathaway', name: 'Berkshire Hathaway', kind: 'institution' },
  });
  if (R.relationsFor(fa).length) {
    const other = R.validateAttachment({ ...fa, relation: 'other', custom: '' });
    assert.equal(other.status, 'validation_error');
    assert.equal(B.composeBlockers([other]).length, 1, 'reported once');
  }
});

test('9. a standard research question has no analyses and no blockers', () => {
  const { attachments } = I.inferComposition('What is the outlook for US inflation next year?');
  agree(attachments);
  assert.ok(attachments.every((a) => R.instructionIssue(a) === null));
});

test('10. a saved and restored composition validates the same way', () => {
  const s = screenOf(SEMIS);
  const restored = JSON.parse(JSON.stringify([s]));
  assert.deepEqual(B.composeBlockers(restored), []);
  const revalidated = restored.map((a) => R.validateAttachment(a));
  assert.equal(revalidated[0].status, 'supported');
  assert.deepEqual(agree(revalidated), []);
});

test('every capability without relationship choices accepts the fallback relation', () => {
  for (const cap of Object.keys(R.CAPABILITIES)) {
    const a = R.makeAnalysis(cap);
    if (R.relationsFor(a).length) continue;
    assert.equal(R.instructionIssue(a), null, cap);
  }
});
