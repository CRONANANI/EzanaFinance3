/**
 * Sonar message actions (Dec 6 2026): the pure rules behind the bar under a Sonar answer
 * (src/lib/sonar/message-actions.js) and where it is mounted.
 * Run: npm run test:sonar-message-actions
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeQuestion,
  versionsFor,
  plain,
  pingText,
  researchText,
  adaptiveText,
  companionText,
  feedbackBody,
  canRate,
  SONAR_REASON_LABELS,
} from '../src/lib/sonar/message-actions.js';

const RUN = '0b9e8d4c-1f2a-4b3c-9d8e-7f6a5b4c3d2e';
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('normalizeQuestion ignores case, spacing and closing punctuation', () => {
  assert.equal(normalizeQuestion('  Why did NVDA   move? '), 'why did nvda move');
  assert.equal(normalizeQuestion('why did nvda move'), 'why did nvda move');
  assert.equal(normalizeQuestion(null), '');
});

test('versionsFor: same question only, oldest first, current placed', () => {
  const entries = [
    { id: 'c', question: 'Why did NVDA move?', at: 30 },
    { id: 'x', question: 'Tesla margins', at: 20 },
    { id: 'a', question: 'why did nvda move', at: 10 },
  ];
  const { list, index } = versionsFor(entries, 'Why did NVDA move', 'c');
  assert.deepEqual(
    list.map((e) => e.id),
    ['a', 'c'],
  );
  assert.equal(index, 1);
});

test('versionsFor: a current answer not yet in the list is the newest version', () => {
  const { list, index } = versionsFor([{ id: 'a', question: 'q', at: 1 }], 'q', 'new');
  assert.deepEqual(
    list.map((e) => e.id),
    ['a', 'new'],
  );
  assert.equal(index, 1);
  assert.equal(versionsFor([], 'q', null).list.length, 0);
});

test('plain strips citation markers, keyword tags and emphasis', () => {
  assert.equal(
    plain('Revenue rose **12%** [1] on [[kw:AI demand]] [S3, E4].'),
    'Revenue rose 12% on AI demand.',
  );
});

test('answer text builders read each answer shape', () => {
  assert.equal(
    pingText({ headline: 'H', answer: 'Body [2]', takeaways: ['One'] }),
    'H\n\nBody\n\n- One',
  );
  assert.equal(
    researchText({
      run: { headline: 'Lead' },
      report: {
        executiveConclusion: { text: 'Conclusion.' },
        keyFindings: [{ title: 'Margin', explanation: 'Up 2 pts' }],
      },
    }),
    'Lead\n\nConclusion.\n\n- Margin: Up 2 pts',
  );
  assert.equal(adaptiveText({ thread: { headline: 'A', summary: 'B' } }), 'A\n\nB');
  assert.equal(
    companionText({ headline: 'H', summary: 'H', findings: [{ text: 'F' }] }),
    'H\n\n- F',
  );
  assert.equal(pingText(null), '');
  assert.equal(researchText({}), '');
});

test('feedbackBody maps presses onto the stored feedback kinds', () => {
  assert.deepEqual(feedbackBody(RUN, 'up'), { runId: RUN, kind: 'helpful' });
  assert.equal(feedbackBody(RUN, 'down'), null, 'thumbs down alone waits for a reason');
  assert.equal(feedbackBody(RUN, null), null, 'a taken-back vote sends nothing');
  assert.deepEqual(feedbackBody(RUN, 'down', 'Not accurate'), {
    runId: RUN,
    kind: 'incorrect_finding',
    note: 'Not accurate',
  });
  assert.deepEqual(feedbackBody(RUN, 'down', 'Other'), {
    runId: RUN,
    kind: 'incomplete',
    note: null,
  });
  assert.deepEqual(feedbackBody(RUN, 'down', 'The chart used the wrong year'), {
    runId: RUN,
    kind: 'incomplete',
    note: 'The chart used the wrong year',
  });
  assert.equal(feedbackBody('ping:123', 'up'), null, 'no stored run, nothing to rate');
  assert.equal(canRate(null), false);
  assert.ok(SONAR_REASON_LABELS.includes('Other'));
});

test('every reason maps to a kind the feedback route accepts', async () => {
  const { FEEDBACK_KINDS } = await import('../src/lib/sonar/engine/telemetry.js');
  for (const label of SONAR_REASON_LABELS) {
    const body = feedbackBody(RUN, 'down', label);
    assert.ok(FEEDBACK_KINDS.includes(body.kind), `${label} -> ${body.kind}`);
  }
});

test('the bar is mounted on the Sonar page boards and in the Companion', () => {
  assert.match(read('src/components/sonar/SonarAnswerFrame.jsx'), /actions = null/);
  assert.match(read('src/components/landing/SonarPingBoard.jsx'), /actions=\{messageActions\}/);
  assert.match(read('src/components/landing/SonarCountryBoard.jsx'), /actions=\{messageActions\}/);
  assert.match(
    read('src/components/sonar/research/ResearchBoard.jsx'),
    /actions=\{messageActions\}/,
  );
  const report = read('src/components/sonar/research/ResearchReport.jsx');
  assert.match(report, /state\.status === 'done'/);
  assert.match(report, /messageActions \? null : <RunFeedback/);
  const section = read('src/components/landing/SonarSection.jsx');
  assert.match(section, /answerReady && typed < 0/, 'not while the ping is still typing');
  const renderer = read('src/components/sonar/companion/SonarCompanionRenderer.jsx');
  assert.match(renderer, /!running && question \? \(\s*<SonarMessageActions/);
  assert.match(renderer, /className="ui-mac-stop"/, 'a stop control while it streams');
});

test('a deep answer regenerates through the offer, never straight into a run', () => {
  const exp = read('src/components/sonar/SonarExperience.jsx');
  const fn = exp.slice(
    exp.indexOf('function regenerateDeep'),
    exp.indexOf('function regenerateDeep') + 500,
  );
  assert.match(fn, /setDeepOffer\(/);
  assert.doesNotMatch(fn, /setDeepRun\(\{/);
});
