/**
 * Sonar 6.7 stabilization (Nov 30 2026): deterministic query families and their answer
 * contracts, contract-based evidence admission, the decline form of a breadth screen,
 * Compose validation before submission, the computed Quick state inside the shell, and the
 * landing pipeline's contract filter.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-7-stabilization.mjs
 *
 * Deterministic: no network, no model call.
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const AC = await import('../src/lib/sonar/answer-contract.js');
const B = await import('../src/lib/sonar/composer/blockers.js');
const SC = await import('../src/lib/sonar/dashboard/screen-charts.js');
const I = await import('../src/lib/sonar/composer/intents.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const SEMI =
  'Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth?';

test('query families: the core matrix routes deterministically', () => {
  const M = [
    [SEMI, ['screen', 'ownership']],
    [
      'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.',
      ['valuation'],
    ],
    ['Is NVIDIA oversold on RSI?', ['technical']],
    ['Which defense contractors depend most on government contracts?', ['screen', 'government']],
    [
      'Which companies lobbying on AI also have members of Congress trading their stock?',
      ['lobbying', 'politician_trading', 'cross_dataset'],
    ],
    ['Who are the largest institutional holders of Apple and how did they change?', ['ownership']],
    ['Compare AMD and Intel operating margins', ['comparison']],
    ["Is Turkey's lira under pressure?", ['macro']],
    ["How exposed is Apple's supply chain to Taiwan?", ['supply_chain']],
    ['Give me a layout of the semiconductor industry', ['industry']],
    ['Who could succeed Jensen Huang as CEO of NVIDIA?', ['leadership']],
    ['Nvidia', []],
  ];
  for (const [q, fams] of M) assert.deepEqual(AC.queryFamilies(q), fams, q);
});

test('query families: a company screen never becomes macro', () => {
  for (const q of [
    SEMI,
    'Which bank stocks have operating margins above 30% and decreasing institutional ownership?',
    'Which semiconductor companies with increasing revenue have margins above 20%?',
  ])
    assert.ok(!AC.queryFamilies(q).includes('macro'), q);
});

test('answer contracts: every family names required, recommended and disallowed cards', () => {
  for (const [f, c] of Object.entries(AC.FAMILY_CONTRACTS)) {
    assert.ok(Array.isArray(c.corpora), f);
    assert.ok(c.required.includes('desk_summary'), `${f} requires the Desk Summary`);
    assert.ok(c.required.includes('followups'), `${f} requires follow-ups`);
    assert.ok(Array.isArray(c.disallowed), f);
  }
  const s = AC.FAMILY_CONTRACTS.screen;
  for (const k of ['kpis', 'ranked_measure', 'funnel', 'results_table', 'checks', 'coverage'])
    assert.ok(s.required.includes(k), k);
  assert.ok(s.disallowed.includes('macro_series'));
  assert.ok(AC.FAMILY_CONTRACTS.government.disallowed.includes('obligations_as_revenue'));
  assert.ok(AC.FAMILY_CONTRACTS.technical.disallowed.includes('synthetic_ohlc'));
});

test('evidence admission: datasets outside the contract are rejected with a reason', () => {
  const items = [
    { corpus: 'congress', title: 'A member bought MSFT' },
    { corpus: 'echo', title: 'Microsoft capex' },
    { corpus: 'markets', title: 'Prediction market on rates' },
    { corpus: 'macro', title: 'Policy rate ranking' },
  ];
  const val = AC.questionContract('What is Microsoft worth on a DCF basis?');
  const r = AC.admitEvidence(val, items);
  assert.deepEqual(
    r.used.map((i) => i.corpus),
    ['echo'],
  );
  assert.deepEqual(r.rejected.map((x) => x.reason).sort(), [
    'macro_not_asked',
    'outside_contract',
    'outside_contract',
  ]);
  assert.ok(AC.REJECTION_TEXT.outside_contract);
  /* A question with no family admits every dataset (macro still needs to be asked). */
  const open = AC.questionContract('Nvidia');
  assert.equal(AC.admitEvidence(open, items).used.length, 3);
  /* A politician question keeps congress evidence. */
  const pol = AC.questionContract('Which members of Congress bought Microsoft this year?');
  assert.ok(AC.admitEvidence(pol, items).used.some((i) => i.corpus === 'congress'));
});

test('screen: "decreasing institutional ownership" is the same measure below zero', () => {
  const q =
    'Which semiconductor companies have operating margins above 25% and decreasing institutional ownership breadth?';
  const f = I.inferComposition(q).attachments[0].params.filters;
  assert.deepEqual(
    f.map((x) => [x.metric, x.op, x.value]),
    [
      ['margin', '>', 25],
      ['institutional_breadth_change', '<', 0],
    ],
  );
  const c = AC.questionContract(q);
  assert.equal(c.screen.conditions[1].label, 'Decreasing institutional ownership');
  assert.equal(
    SC.condPhrase({ metric: 'institutional_breadth_change', op: '<', value: 0 }),
    'falling 13F managers',
  );
  /* The rise form is unchanged. */
  assert.equal(I.inferComposition(SEMI).attachments[0].params.filters[1].op, '>');
});

test('Compose: invalid configurations are stopped before Enter, with the reason', () => {
  assert.deepEqual(
    B.composeBlockers([{ kind: 'analysis', capability: 'financial-screen', status: 'supported' }]),
    [],
  );
  const out = B.composeBlockers([
    {
      kind: 'analysis',
      capability: 'financial-screen',
      status: 'validation_error',
      issues: [{ message: 'Margin must be between 0 and 100' }],
    },
    {
      kind: 'analysis',
      capability: 'financial-screen',
      status: 'supported',
      relation: 'other',
      custom: 'x',
    },
    { kind: 'analysis', capability: 'financial-screen', status: 'conditional' },
  ]);
  assert.equal(out.length, 2, 'a conditional analysis does not block');
  assert.match(out[0], /Margin must be between 0 and 100\.$/);
  assert.match(out[1], /write the instruction in a few words/);
  const bar = read('src/components/sonar/SonarAnswerQueryBar.jsx');
  const submit = bar.slice(bar.indexOf('const submit = async'));
  assert.ok(
    submit.indexOf('composeBlockers(composer.items)') < submit.indexOf('onSubmit?.(q, ctx'),
    'checked before anything runs',
  );
});

test('shell: the computed Quick state renders inside SonarAnswerFrame with the three controls', () => {
  const s = read('src/components/landing/SonarSection.jsx');
  const fn = s.slice(s.indexOf('function ComputedInShell'));
  assert.match(fn, /workspaceTools\(\{/);
  assert.match(fn, /<SonarAnswerFrame present=\{\['summary'\]\} tools=\{tools\}>/);
  assert.match(s, /<ComputedInShell/);
});

test('pipeline: the landing retrieval keeps only datasets inside the contract', () => {
  const lp = read('src/lib/sonar/landing-pipeline.js');
  assert.match(lp, /admissibleCorpora\(queryFamilies\(query\)\)/);
  assert.match(lp, /if \(!inContract\(it\)\) return false;/);
  assert.match(lp, /&& inContract\(it\)\)/);
});

test('no model call was made', () => {
  assert.equal(llmRequests.length, 0);
});
