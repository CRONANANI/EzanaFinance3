/**
 * The written-answer evaluation (Phase III). Without --run it spends nothing: it prints the
 * cases, what a run would cost and the limits proposed for approval, and scores the calculated
 * portfolio answers, which need no model.
 *
 *   npm run eval:sonar-answers                       plan and estimate
 *   npm run eval:sonar-answers -- --run              after approval; see answer-suite.js
 *     [--only id,id] [--split heldout|development] [--no-review]
 *
 * A paid run reads its approval from docs/sonar/evaluation/authorization.json, which a person
 * writes: { "by", "at", "expiresAt", "maxUsd", "maxRequests" }. Research cases also need the
 * production read keys. Answers are written to scripts/out/ for review.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ANSWER_CASES, ANSWER_HELDOUT } from '../src/lib/sonar/engine/eval/answer-cases.js';
import {
  estimateSuite,
  faultyRunners,
  portfolioAnswer,
  researchAnswer,
  runAnswerSuite,
  stepGate,
} from '../src/lib/sonar/engine/eval/answer-suite.js';
import { judge } from '../src/lib/sonar/engine/eval/answer-rubric.js';
import { runSynthetic } from '../src/lib/sonar/dev/portfolio-run.js';
import { PORTFOLIOS, REFERENCE } from '../src/lib/sonar/dev/portfolio-fixtures.js';

const args = process.argv.slice(2);
const opt = (k) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : null);
const only = opt('only')?.split(',');
/* Final examples first: a run that stops at its limit has then covered what matters most. */
const split = opt('split');
const all = [
  ...ANSWER_HELDOUT.map((c) => ({ ...c, split: 'heldout' })),
  ...ANSWER_CASES.map((c) => ({ ...c, split: 'development' })),
].filter((c) => !split || c.split === split);
const cases = all.filter((c) => !only || only.includes(c.id));
const review = !args.includes('--no-review');
const AUTH = 'docs/sonar/evaluation/authorization.json';

const calculate = (c) => {
  const acc = c.account === 'reference' ? REFERENCE() : PORTFOLIOS[c.account]();
  return runSynthetic(c.question, acc, {
    page: { portfolio: { source: acc.book.source, benchmark: 'SPY', period: '6M' } },
  });
};

if (!args.includes('--run')) {
  const e = estimateSuite(cases, { review });
  console.log(
    `${e.suite}: ${e.cases} cases (${e.steps.portfolio} portfolio, ${e.steps.research} research, ${e.steps.review} reviews)`,
  );
  console.log(
    `Estimate $${e.estimateUsd} and up to ${e.requests} requests. For limits above it, a person would have to approve: $${e.proposedMaxUsd}, ${e.proposedMaxRequests} requests.`,
  );
  console.log('Nothing was sent to a model.\n');
  for (const c of cases.filter((x) => x.kind === 'portfolio')) {
    const { payload } = calculate(c);
    const v = judge(portfolioAnswer(payload), c);
    console.log(
      `${v.status.padEnd(13)} ${c.split.padEnd(12)} ${c.id}: ${payload.headline}${v.hard.length ? ` | ${v.hard.map((h) => `${h.id}: ${h.detail}`).join('; ')}` : ''}`,
    );
  }
  process.exit(0);
}

const authorization = existsSync(AUTH) ? JSON.parse(readFileSync(AUTH, 'utf8')) : null;
const first = stepGate({
  env: process.env,
  authorization: authorization || {},
  step: cases[0].kind,
  spentUsd: 0,
  requests: 0,
});
if (!first.ok) {
  console.error(`Not run: ${first.reason}.`);
  process.exit(1);
}

const { collectUsage, synthesizePrivate, synthesizeWithFallback } =
  await import('../src/lib/sonar/llm-providers.js');
const { summarizeUsage } = await import('../src/lib/sonar/model-usage.js');
const { planPortfolio } = await import('../src/lib/sonar/portfolio/plan.js');
const { synthesize } = await import('../src/lib/sonar/portfolio/synthesis.js');
const usageOf = (calls) => {
  const u = summarizeUsage(calls);
  return { usd: u.total.usd, requests: calls.length };
};

async function runCase(c) {
  if (c.kind === 'portfolio') {
    const { payload, intent } = calculate(c);
    /* The writer always runs here, also for questions production answers from the calculation. */
    const plan = { ...planPortfolio(c.question, intent), path: 'analyst' };
    const { result, calls } = await collectUsage(() =>
      synthesize(payload, plan, {
        complete: (x) => synthesizePrivate({ ...x, think: 'off' }),
      }),
    );
    return { answer: portfolioAnswer(result), usage: usageOf(calls) };
  }
  const { getAdminClient } = await import('../src/lib/supabase/index.js');
  const { runResearch } = await import('../src/lib/sonar/engine/engine.js');
  const { RUNNERS } = await import('../src/lib/sonar/engine/sources.js');
  const seen = [];
  const { result, calls } = await collectUsage(() =>
    runResearch(c.subject ? `${c.subject.ticker}: ${c.question}` : c.question, {
      admin: getAdminClient(),
      depth: c.depth,
      emit: (type, data) => type === 'evidence' && seen.push(...(data?.selected || [])),
      evidenceOverride: c.fault ? { runners: faultyRunners(RUNNERS, c.fault) } : null,
    }),
  );
  return { answer: researchAnswer(result, seen), usage: usageOf(calls) };
}

const out = await runAnswerSuite({
  cases,
  authorization,
  runCase,
  review: review
    ? async ({ system, user }) => {
        const { result, calls } = await collectUsage(() =>
          synthesizeWithFallback({ system, user, maxTokens: 900 }),
        );
        return { text: result.answer, usage: usageOf(calls) };
      }
    : null,
  onResult: (r) =>
    console.log(
      `${(r.verdict?.status || 'infrastructure').padEnd(14)} ${r.id} ${r.verdict?.score ?? ''} ${r.verdict?.hard.map((h) => h.id).join(',') || r.infrastructure || ''}`,
    ),
});
mkdirSync('scripts/out', { recursive: true });
const file = `scripts/out/sonar-answers-${Date.now()}.json`;
writeFileSync(file, JSON.stringify({ authorization, ...out }, null, 2));
console.log(
  `\n${out.rows.length} of ${cases.length} cases, $${out.spentUsd}, ${out.requests} requests${out.stopped ? `. Stopped: ${out.stopped}` : ''}\nWrote ${file}`,
);
