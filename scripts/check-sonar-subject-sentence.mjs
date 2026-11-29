/**
 * Sonar subject reader: a company name never runs into the next sentence
 * (Nov 29 2026). "valuation of Microsoft. Show the assumptions" used to read
 * "Microsoft. Show", so the auto-configured DCF card reported that it matched no
 * company. Initials ("U.S. Steel") continue a name; company suffixes end one.
 *   node --no-warnings --test scripts/check-sonar-subject-sentence.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractSubject, extractRelation, splitSentences } from '../src/lib/sonar/composer/subject.js';

test('the reported question reads Microsoft', () => {
  assert.equal(
    extractSubject(
      'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.',
    ),
    'Microsoft',
  );
});

test('sentence breaks end a name that follows its keyword', () => {
  const cases = {
    'DCF of Microsoft. Show the assumptions': 'Microsoft',
    'What is the DCF value of Microsoft? Show capex': 'Microsoft',
    'Value NVIDIA. What is the terminal value?': 'NVIDIA',
    'Analyze Microsoft Corp. Then show the DCF': 'Microsoft Corp',
    'DCF of Coca-Cola Co. Show inputs': 'Coca-Cola Co',
    'Fundamentals of Berkshire Hathaway Inc. Show margins': 'Berkshire Hathaway Inc',
  };
  for (const [q, want] of Object.entries(cases)) assert.equal(extractSubject(q), want, q);
});

test('initials continue a name', () => {
  assert.equal(extractSubject('Valuation of U.S. Steel. Show the inputs'), 'U.S. Steel');
  assert.equal(extractSubject('Fundamentals of J.P. Morgan. Show margins'), 'J.P. Morgan');
});

test('a name before its keyword keeps its own sentence', () => {
  assert.equal(extractSubject('Yes. Nvidia shares fell after the news.'), 'Nvidia');
  assert.equal(extractSubject("Analyze Nancy Pelosi's holdings. Then rank them"), 'Nancy Pelosi');
});

test('single-sentence questions are unchanged', () => {
  assert.equal(extractSubject('DCF valuation of Microsoft'), 'Microsoft');
  assert.equal(extractSubject("Analyze BlackRock's holdings"), 'BlackRock');
  assert.equal(extractRelation('Analyze Apple. Then compare it with Google.')?.left ?? 'Apple', 'Apple');
});

test('splitSentences', () => {
  assert.deepEqual(splitSentences('Microsoft. Show'), ['Microsoft', 'Show']);
  assert.deepEqual(splitSentences('U.S. Steel'), ['U.S. Steel']);
  assert.deepEqual(splitSentences('Apple Inc. Show'), ['Apple Inc.', 'Show']);
});
