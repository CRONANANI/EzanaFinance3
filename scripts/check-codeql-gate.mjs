#!/usr/bin/env node
/* The CodeQL gate closes when it should. Usage: npm run test:codeql-gate */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { listFaults, serious, unaccepted } from './check-codeql.mjs';

const answer = (...results) => ({
  runs: [
    {
      tool: {
        driver: { rules: [] },
        extensions: [
          {
            rules: [
              { id: 'js/high', properties: { tags: ['security'], 'security-severity': '7.8' } },
              { id: 'js/low', properties: { tags: ['security'], 'security-severity': '5.0' } },
              { id: 'js/unrated', properties: { tags: ['security'] } },
              { id: 'js/style', properties: { tags: ['maintainability'] } },
            ],
          },
        ],
      },
      results: results.map(([ruleId, uri]) => ({
        ruleId,
        message: { text: 'x' },
        locations: [{ physicalLocation: { artifactLocation: { uri }, region: { startLine: 3 } } }],
      })),
    },
  ],
});
const entry = {
  rule: 'js/high',
  file: 'a.js',
  count: 1,
  reason: 'a reason that is long enough to be one',
  owner: 'repository owner',
  severity: 'high',
  component: 'x',
  exposure: 'none',
  mitigation: 'none',
  plan: 'fix it',
  until: '2027-02-28',
};
const NOW = new Date('2027-01-01');

test('high, critical, unrated and unknown security findings count; the rest does not', () => {
  const f = serious(
    answer(
      ['js/high', 'a.js'],
      ['js/low', 'a.js'],
      ['js/unrated', 'a.js'],
      ['js/style', 'a.js'],
      ['js/new', 'a.js'],
    ),
  );
  assert.deepEqual(
    f.map((x) => x.rule),
    ['js/high', 'js/unrated', 'js/new'],
  );
});

test('no answer is not a pass', () => {
  assert.throws(() => serious({}), /no answer/);
  assert.throws(() => serious({ runs: [] }), /no answer/);
  assert.throws(() => serious({ runs: [{}] }), /no list/);
});

test('an accepted finding covers one rule in one file, its own number, until its date', () => {
  const one = serious(answer(['js/high', 'a.js']));
  assert.equal(unaccepted(one, [entry], NOW).length, 0);
  assert.equal(unaccepted(one, [entry], new Date('2027-03-01')).length, 1, 'until its date');
  assert.equal(unaccepted(serious(answer(['js/high', 'b.js'])), [entry], NOW).length, 1);
  const two = serious(answer(['js/high', 'a.js'], ['js/high', 'a.js']));
  assert.equal(unaccepted(two, [entry], NOW).length, 1, 'a new one beside it still counts');
});

test('an entry without a reason, an owner or an end is refused', () => {
  assert.deepEqual(listFaults([entry]), []);
  for (const k of ['reason', 'owner', 'until', 'count', 'rule', 'severity', 'exposure', 'plan'])
    assert.notEqual(listFaults([{ ...entry, [k]: undefined }]).length, 0, k);
  assert.notEqual(listFaults([{ ...entry, file: 'src/*' }]).length, 0);
});

test('our own list is in order, and every file in it exists', () => {
  const list = JSON.parse(readFileSync(new URL('./codeql-accepted.json', import.meta.url), 'utf8'));
  assert.deepEqual(listFaults(list), []);
  for (const a of list) assert.ok(existsSync(a.file), `${a.file} is gone: remove its entry`);
});
