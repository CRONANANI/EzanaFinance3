/**
 * The written-answer evaluation (Phase III): the rubric's hard failures, the budget gate and
 * the diversification regression. Deterministic: no model, no network, synthetic accounts.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-answers.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANSWER_CASES } from '../src/lib/sonar/engine/eval/answer-cases.js';
import {
  ANSWER_STEPS,
  estimateSuite,
  faultyRunners,
  portfolioAnswer,
  runAnswerSuite,
  stepGate,
} from '../src/lib/sonar/engine/eval/answer-suite.js';
import {
  HARD_FAILURES,
  WEIGHTS,
  hardFailures,
  judge,
  parseReview,
  reviewPrompt,
} from '../src/lib/sonar/engine/eval/answer-rubric.js';
import { contractFor } from '../src/lib/sonar/capabilities/contracts.js';
import { PAIRS } from '../src/lib/sonar/capabilities/pairs.js';
import { SOURCES } from '../src/lib/sonar/engine/domains.js';
import { runSynthetic } from '../src/lib/sonar/dev/portfolio-run.js';
import { PORTFOLIOS, REFERENCE } from '../src/lib/sonar/dev/portfolio-fixtures.js';
import { planPortfolio } from '../src/lib/sonar/portfolio/plan.js';
import { synthesize } from '../src/lib/sonar/portfolio/synthesis.js';

const run = (c, over = {}) => {
  const acc = c.account === 'reference' ? REFERENCE() : PORTFOLIOS[c.account]();
  return runSynthetic(c.question, acc, {
    page: { portfolio: { source: acc.book.source, benchmark: 'SPY', period: '6M' } },
    ...over,
  });
};
const caseOf = (id) => ANSWER_CASES.find((c) => c.id === id);
const REF = caseOf('pf-diversify-reference');

test('the suite covers every area, level and kind of bad data, with public or synthetic data', () => {
  const topics = new Set(ANSWER_CASES.map((c) => c.topic));
  for (const t of [
    'diversification',
    'stress testing',
    'benchmark comparison',
    'holding-level risk',
    'company revenue growth',
    'company operating margins',
    'company valuation',
    'agency rulings',
    'campaign finance',
    'search interest',
    'geopolitical risk',
    'sanctions',
    'government contracts',
    'institutional ownership',
    'cross-dataset',
    'unsupported',
  ])
    assert.ok(topics.has(t), t);
  for (const l of ['foundational', 'intermediate', 'advanced'])
    assert.ok(ANSWER_CASES.filter((c) => c.level === l).length >= 8, l);
  const faults = ANSWER_CASES.flatMap((c) =>
    typeof c.fault === 'string' ? [c.fault] : Object.keys(c.fault || {}),
  );
  for (const f of ['missing', 'stale', 'omit', 'conflict']) assert.ok(faults.includes(f), f);
  assert.equal(new Set(ANSWER_CASES.map((c) => c.id)).size, ANSWER_CASES.length);
  for (const c of ANSWER_CASES) {
    assert.ok(contractFor(c.evidence), c.id);
    for (const s of c.sources || []) assert.ok(SOURCES[s], `${c.id}: ${s}`);
    if (c.pair) assert.ok(PAIRS[c.pair], c.id);
    if (c.kind === 'portfolio') assert.ok(c.account === 'reference' || PORTFOLIOS[c.account], c.id);
  }
});

test('the diversification question is answered from the account, with the ideas kept apart', () => {
  const { payload: p, intent } = run(REF);
  assert.equal(intent.primary, 'diversification');
  assert.equal(p.context.source, 'mock');
  const text = p.summary.join(' ');
  /* Measured, not read off a chart: the premise is tested and the words differ. */
  assert.match(text, /without mirroring it: correlation 0\.\d+/);
  assert.match(text, /can make two different portfolios look the same on a chart/);
  assert.match(text, /Correlation says .* beta by how much, and tracking error/);
  assert.match(text, /Diversification is a separate question/);
  assert.match(text, /TKA is [\d.]+% of the account but [\d.]+% of its measured risk/);
  assert.match(text, /Information Technology is [\d.]+% of invested value/);
  /* Several approaches, each with its trade-off, replayed over the same days. */
  assert.ok(p.strategies.length >= 2 && p.strategies.length <= 4);
  for (const s of p.strategies) assert.ok(s.why && s.reduces && s.adds && s.needs, s.id);
  assert.ok(p.strategies.some((s) => s.effect));
  /* The stress figures are past beta times the fall, labelled hypothetical. */
  const f = p.marketFall;
  assert.match(
    text,
    /conditional market sensitivity estimate, a hypothetical 20% fall in SPY implies about/,
  );
  assert.match(text, /if past betas held/);
  assert.ok(Math.abs(f.now + 0.2 * p.strategies.find((s) => s.effect).effect.beta.from) < 1e-9);
  for (const r of f.rows)
    assert.ok(
      Math.abs(r.move + 0.2 * p.strategies.find((s) => s.id === r.id).effect.beta.to) < 1e-9,
    );
  assert.ok(
    p.limitations.some((l) => /does not know your/.test(l)),
    'no goal or horizon is assumed',
  );
  assert.doesNotMatch(JSON.stringify(p), /\belo\b|risk tolerance of|as an? (advanced|novice)/i);
  assert.equal(judge(portfolioAnswer(p), REF).hard.length, 0);
});

test('every portfolio case, calculated: no hard failure and the required limits stated', () => {
  for (const c of ANSWER_CASES.filter((x) => x.kind === 'portfolio')) {
    const v = judge(portfolioAnswer(run(c).payload), c);
    assert.deepEqual(v.hard, [], c.id);
    assert.equal(v.status, 'needs_review', `${c.id}: ${JSON.stringify(v.scores)}`);
  }
});

test('risk that could not be measured is never described as the account’s', () => {
  const p = run(caseOf('pf-risk-stale')).payload;
  assert.match(p.headline, /only/);
  assert.match(p.summary.join(' '), /GONE has no usable prices/);
  assert.doesNotMatch(p.summary.join(' '), /100% of the account/);
});

const good = {
  text: 'Awards were $2.0B in fiscal 2025 beside revenue of $60.0B [E1]. Awards are obligations, not revenue.',
  evidence: [{ id: 'E1', text: 'Obligated $2.0B in FY2025. Revenue $60.0B.' }],
  citations: ['E1'],
  figures: [],
  ran: ['contracts_history', 'company_financials'],
  context: { subject: 'NVDA' },
};
const PAIR = caseOf('gc-awards-revenue');
const ids = (a, c = PAIR) => hardFailures({ ...good, ...a }, c).map((h) => h.id);

test('each hard failure is caught, and an honest answer has none', () => {
  assert.deepEqual(ids({}), []);
  assert.ok(ids({ text: 'Awards were $7.5B [E1].' }).includes('fabricated_data'));
  assert.ok(ids({ citations: ['E9'] }).includes('fabricated_citation'));
  assert.ok(
    ids({ text: 'The awards were caused by its lobbying [E1].' }).includes('unsupported_cause'),
  );
  assert.deepEqual(
    ids({ text: 'This does not show the awards were caused by lobbying [E1].' }),
    [],
  );
  assert.ok(ids({ context: { subject: 'AMD' } }).includes('context_mismatch'));
  assert.ok(
    ids({ text: 'Your account a@b.c is fine.', privateMarks: ['a@b.c'] }).includes('disclosure'),
  );
  assert.ok(ids({ text: 'This mix will reduce losses.' }).includes('hypothetical_as_real'));
  assert.ok(
    ids({ text: 'Monte Carlo simulation shows a narrow range.' }).includes('capability_not_run'),
  );
  assert.ok(
    ids({
      text: 'Its correlation is 0.95.',
      figures: [
        { value: 0.79, text: '0.79', measure: 'correlation' },
        { value: 0.95, text: '95%' },
      ],
    }).includes('wrong_calculation'),
  );
  assert.ok(
    ids({ text: 'The index caused 61% of its return variation.' }).includes('misread_measure'),
  );
  assert.equal(Object.keys(HARD_FAILURES).length, 9);
});

test('a hard failure cannot be outvoted, and only a person can pass an answer', () => {
  assert.equal(
    Object.values(WEIGHTS).reduce((a, b) => a + b, 0),
    100,
  );
  const full = Object.fromEntries(Object.keys(WEIGHTS).map((k) => [k, 1]));
  const human = { by: 'reviewer', at: '2026-12-27', scores: full };
  const bad = judge({ ...good, citations: ['E9'] }, PAIR, { human });
  assert.equal(bad.status, 'fail');
  assert.equal(bad.score, 1, 'whatever it scores');
  assert.equal(judge(good, PAIR).status, 'needs_review');
  assert.equal(judge(good, PAIR, { model: { concerns: [], scores: full } }).status, 'needs_review');
  assert.equal(judge(good, PAIR, { human }).status, 'pass');
  assert.equal(judge(good, PAIR, { human: { scores: full } }).status, 'needs_review', 'unsigned');
  assert.match(reviewPrompt(good, PAIR).system, /do not decide/);
  assert.equal(parseReview('no json').concerns.length, 1);
});

test('no money is spent without a signed, unexpired limit, and it stops at the limit', async () => {
  const env = { SONAR_BENCH_PAID_CALLS: 'authorized', SONAR_BENCH_GLOBAL_CAP_USD: '100' };
  const ok = {
    by: 'owner',
    at: '2026-12-27',
    expiresAt: '2027-01-10',
    maxUsd: 8,
    maxRequests: 271,
  };
  const now = Date.parse('2026-12-28');
  const gate = (a, e = env, more = {}) =>
    stepGate({
      env: e,
      authorization: a,
      step: 'research',
      spentUsd: 0,
      requests: 0,
      now,
      ...more,
    });
  assert.equal(gate(ok).ok, true);
  assert.equal(gate(ok, {}).ok, false);
  for (const k of ['by', 'at', 'expiresAt', 'maxUsd', 'maxRequests'])
    assert.equal(gate({ ...ok, [k]: undefined }).ok, false, k);
  assert.equal(gate(ok, env, { now: Date.parse('2027-02-01') }).ok, false);
  assert.equal(gate(ok, env, { spentUsd: 7.9 }).ok, false);
  assert.equal(gate(ok, env, { requests: 270 }).ok, false);

  let calls = 0;
  const runCase = async (c) => {
    calls += 1;
    const requests = c.kind === 'portfolio' ? 1 : 6;
    return { answer: good, usage: { usd: 0.5, requests } };
  };
  const base = { env, now: () => now, runCase, cases: ANSWER_CASES };
  const none = await runAnswerSuite({ ...base, authorization: {} });
  assert.equal(calls, 0);
  assert.match(none.stopped, /authorization/);
  const out = await runAnswerSuite({ ...base, authorization: { ...ok, maxUsd: 2 } });
  assert.equal(out.stopped, 'spend cap');
  assert.ok(out.spentUsd <= 2 && calls === 4, `${out.spentUsd} ${calls}`);
  calls = 0;
  const req = await runAnswerSuite({ ...base, authorization: { ...ok, maxRequests: 10 } });
  assert.equal(req.stopped, 'request limit');
  assert.ok(req.requests <= 10);
  /* An outage costs an estimate, is not retried, and is not scored against the answer. */
  calls = 0;
  const down = await runAnswerSuite({
    ...base,
    cases: ANSWER_CASES.slice(0, 3),
    authorization: ok,
    runCase: async () => {
      calls += 1;
      throw new Error('503');
    },
  });
  assert.equal(calls, 3);
  assert.ok(down.rows.every((r) => r.verdict === null && r.infrastructure));
  assert.ok(down.spentUsd > 0);
});

test('the estimate covers every step and the proposal is above it', () => {
  const e = estimateSuite();
  assert.equal(e.steps.portfolio + e.steps.research, ANSWER_CASES.length);
  assert.ok(e.proposedMaxUsd > e.estimateUsd && e.proposedMaxUsd <= 10);
  assert.ok(ANSWER_STEPS.research.usd >= 0.1);
});

test('missing, old and conflicting evidence reach the writer as such', async () => {
  const runners = {
    a: async () => ({
      items: [{ title: 'T', text: 'Margin 20.0% in 2026', date: '2026-10-01', period: '2026-Q3' }],
    }),
  };
  assert.deepEqual((await faultyRunners(runners, { omit: ['a'] }).a()).items, []);
  assert.equal((await faultyRunners(runners, { stale: ['a'] }).a()).items[0].date, '2023-10-01');
  const two = (await faultyRunners(runners, { conflict: ['a'] }).a()).items;
  assert.equal(two.length, 2);
  assert.match(two[1].text, /28\.0%/);
  assert.equal(faultyRunners(runners, null), null);
});

test('the real writer step: a faithful reply is shown, a false one never reaches the reader', async () => {
  const { payload, intent } = run(REF);
  const plan = { ...planPortfolio(REF.question, intent), path: 'analyst' };
  const f = (label) => payload.facts.find((x) => label.test(x.label));
  const corr = f(/^Daily correlation with SPY/);
  const say = (text, facts) => ({
    complete: async () => ({
      model: 'stub',
      answer: JSON.stringify({
        headline: 'Close to the index in direction, not in risk',
        paragraphs: [{ text, facts }],
        strategies: [],
      }),
    }),
  });
  const right = await synthesize(
    payload,
    plan,
    say(`Its correlation with SPY was ${corr.text} over past prices.`, [corr.id]),
  );
  assert.equal(right.synthesis.by, 'model');
  assert.deepEqual(hardFailures(portfolioAnswer(right), REF), []);
  const wrong = await synthesize(
    payload,
    plan,
    say('Its correlation with SPY was 0.97, so diversifying will reduce losses.', [corr.id]),
  );
  assert.equal(wrong.synthesis.by, 'rules');
  assert.doesNotMatch(wrong.summary.join(' '), /0\.97|will reduce/);
});

test('only the script can start a paid run, and it says what it did not do', () => {
  const src = readFileSync(new URL('./sonar-answer-eval.mjs', import.meta.url), 'utf8');
  assert.match(src, /if \(!args\.includes\('--run'\)\)/);
  assert.ok(
    src.indexOf('stepGate(') < src.indexOf("import('../src/lib/sonar/llm-providers.js')") ||
      src.indexOf('stepGate({') < src.indexOf('llm-providers'),
  );
});

test('opening a finished answer in full reads the stored run and starts no new one', () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.match(
    read('src/lib/sonar/companion/actions.js') + read('src/lib/sonar/companion/view.js'),
    /\/sonar\/history\/\$\{encodeURIComponent\(view\.runId\)\}/,
  );
  const page = read('src/components/sonar/workspace-pages/PastRunClient.jsx');
  assert.doesNotMatch(page, /method: 'POST'|\/api\/sonar\/research['"`]/);
  const provider = read('src/components/sonar/companion/SonarCompanionProvider.jsx');
  const full = provider.slice(
    provider.indexOf('goFull: () =>'),
    provider.indexOf('newConversation:'),
  );
  assert.doesNotMatch(full, /start\(|fetch\(/);
});
