/**
 * What leads an answer and how much it shows (Dec 31 2026): fixed rules, no model.
 *   npm run test:sonar-emphasis
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PRESENTATION_LEVELS,
  figuresIn,
  findingOf,
  orderCharts,
  presentationLevel,
  toneOf,
  withoutRepeats,
} from '../src/lib/sonar/presentation/emphasis.js';
import { composeDashboard } from '../src/lib/sonar/dashboard/compose.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('simple questions stay simple, layered ones get room', () => {
  for (const [q, level] of [
    ['What is Apple’s market cap?', 1],
    ['How much cash does Microsoft have?', 1],
    ['Show Palantir’s government contracts', 2],
    ['Why did Microsoft fall and which peers held up?', 3],
    ['Compare NVIDIA and AMD', 3],
    ['Stress test my portfolio: what if technology falls 20%?', 4],
    ['Who owns it? And who sold?', 4],
  ])
    assert.equal(presentationLevel(q), level, q);
  const caps = Object.values(PRESENTATION_LEVELS).map((l) => l.charts);
  assert.deepEqual(
    caps,
    [...caps].sort((a, b) => a - b),
  );
});

test('one figure asked for draws at most two charts, even in deep research', () => {
  const vis = (id, metric) => ({
    id,
    type: 'visual',
    title: metric,
    vis: {
      id,
      type: 'bars',
      metric,
      title: metric,
      unit: 'USD',
      source: 'S',
      rows: [
        { label: 'A', value: 3 },
        { label: 'B', value: 2 },
        { label: 'C', value: 1 },
      ],
    },
  });
  const cards = (question) =>
    composeDashboard({
      question,
      depth: 'deep',
      candidates: [vis('a', 'Cash'), vis('b', 'Revenue'), vis('c', 'Market cap')],
    });
  const simple = cards('What is Apple’s market cap?');
  assert.equal(simple.level, 1);
  assert.ok(simple.budget === 2 && simple.cards.filter((c) => c.type === 'visual').length <= 2);
  assert.equal(cards('Compare Apple with Microsoft on cash and revenue').level, 3);
});

test('only returns are coloured, and the sign is in the text', () => {
  assert.equal(toneOf({ id: 'return', label: 'Return', text: '-2.1%' }), 'neg');
  assert.equal(toneOf({ label: 'One-year return', text: '+2.1%' }), 'pos');
  assert.equal(toneOf({ label: 'Total debt', text: '+$2B' }), null);
});

test('a figure on screen is not said again; an explanation stays', () => {
  const shown = figuresIn(['+1.9%', '2.1']);
  assert.equal(
    withoutRepeats('It rose 1.9%, ahead by 2.1 points. Two holdings explain most of it.', shown),
    'Two holdings explain most of it.',
  );
});

test('a paragraph becomes a headline and its explanation, without losing a word', () => {
  const f = findingOf('Broadcom led the week. It added 0.6 points while weights did not change.');
  assert.equal(f.title, 'Broadcom led the week');
  assert.match(f.text, /^It added/);
  assert.equal(findingOf('Short.').title, undefined);
  assert.deepEqual(orderCharts([], {}), []);
});

test('page and widget read one set of rules and no language model lays anything out', () => {
  for (const f of [
    'src/lib/sonar/dashboard/compose.js',
    'src/lib/sonar/presentation/answer-dashboard.js',
  ])
    assert.match(read(f), /presentationLevel/, f);
  assert.doesNotMatch(read('src/lib/sonar/presentation/emphasis.js'), /fetch\(|anthropic|llm/i);
});
