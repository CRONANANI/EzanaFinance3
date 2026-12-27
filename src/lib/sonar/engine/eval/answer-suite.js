/**
 * Runs the written-answer suite (answer-cases.js) through the real pipeline, inside a hard
 * budget (Phase III, Dec 27 2026). SERVER AND SCRIPTS ONLY.
 *
 * Nothing here can spend by accident. A paid run needs all of:
 *   - SONAR_BENCH_PAID_CALLS=authorized and SONAR_BENCH_GLOBAL_CAP_USD in the environment
 *     (bench-budget.js, the same gate the model benchmark uses)
 *   - an authorization a person wrote: { by, at, expiresAt, maxUsd, maxRequests }
 *   - room for the next step's estimate under both limits, checked before every step
 * Cases run one at a time and once each. There is no retry and no loop: a case that fails is
 * recorded as failed. Spend is what the provider reported, and never less than one request's
 * estimate when it reported nothing.
 */
import { paidStepGate } from './bench-budget.js';
import { ANSWER_CASES, ANSWER_SUITE } from './answer-cases.js';
import { judge, parseReview, reviewPrompt, summarizeCategories } from './answer-rubric.js';

/* List-price ceilings per step (USD) and the most model requests each can make. Portfolio: one
   writer call. Research, standard depth: query understanding, up to four specialists, the writer
   and one repair. Review: one call. */
export const ANSWER_STEPS = {
  portfolio: { usd: 0.03, requests: 1 },
  research: { usd: 0.12, requests: 7 },
  review: { usd: 0.04, requests: 1 },
};
/* The part of an answer set a person must read. */
export const REVIEW_SHARE = 1;

export function estimateSuite(cases = ANSWER_CASES, { review = true } = {}) {
  const n = { portfolio: 0, research: 0 };
  for (const c of cases) n[c.kind] += 1;
  const steps = { ...n, review: review ? cases.length : 0 };
  const sum = (k) =>
    Object.entries(steps).reduce((t, [step, count]) => t + count * ANSWER_STEPS[step][k], 0);
  const usd = Number(sum('usd').toFixed(2));
  return {
    suite: ANSWER_SUITE,
    cases: cases.length,
    steps,
    estimateUsd: usd,
    requests: sum('requests'),
    /* Half as much again, for prompts longer than expected. A limit, not a target. */
    proposedMaxUsd: Math.ceil(usd * 1.5),
    proposedMaxRequests: Math.ceil(sum('requests') * 1.1),
  };
}

/** May the next step start? The money gate, then the request limit. */
export function stepGate({ env, authorization, step, spentUsd, requests, now = Date.now() }) {
  const s = ANSWER_STEPS[step];
  const money = paidStepGate({
    env,
    suite: { id: ANSWER_SUITE, authorization, maxConcurrent: 1 },
    state: { suiteSpentUsd: spentUsd, globalSpentUsd: spentUsd },
    estimateUsd: s.usd,
    now,
  });
  if (!money.ok) return money;
  if (!(Number(authorization.maxRequests) > 0))
    return { ok: false, reason: 'the authorization names no request limit' };
  if (!authorization.expiresAt) return { ok: false, reason: 'the authorization has no end date' };
  if (requests + s.requests > Number(authorization.maxRequests))
    return { ok: false, reason: 'request limit' };
  return { ok: true };
}

/** Evidence with the case's fault applied, as wrappers around the engine's own runners. */
export function faultyRunners(runners, fault) {
  if (!fault || typeof fault !== 'object') return null;
  const out = { ...runners };
  const wrap = (ids, change) => {
    for (const id of ids || [])
      if (runners[id]) out[id] = async (...args) => change(await runners[id](...args), id);
  };
  const back = (d) =>
    /^\d{4}/.test(String(d || '')) ? String(d).replace(/^\d{4}/, (y) => String(y - 3)) : d;
  wrap(fault.omit, () => ({ items: [] }));
  wrap(fault.stale, (r) => ({
    ...r,
    items: (r?.items || []).map((i) => ({ ...i, date: back(i.date), period: back(i.period) })),
  }));
  wrap(fault.conflict, (r) => {
    const first = (r?.items || []).find((i) => /\d+(\.\d+)?%/.test(i.text || ''));
    return first
      ? {
          ...r,
          items: [
            ...r.items,
            {
              ...first,
              title: `${first.title} (second record)`,
              text: first.text.replace(/(\d+(?:\.\d+)?)%/, (_, n) => `${(n * 1.4).toFixed(1)}%`),
            },
          ],
        }
      : r;
  });
  return out;
}

/** The answer object the rubric reads, from a portfolio payload. */
export function portfolioAnswer(p) {
  const measures = { correlation: 'correlation', beta: 'beta', trackingError: 'tracking error' };
  return {
    headline: p.headline,
    text: [...(p.summary || []), ...(p.strategies || []).map((s) => s.note).filter(Boolean)].join(
      ' ',
    ),
    evidence: [],
    citations: [],
    figures: [
      ...(p.facts || []).map((f) => ({
        value: f.value,
        text: f.text,
        label: f.label,
        measure: measures[f.kind] || null,
      })),
      ...(p.metrics || []).map((m) => ({ value: m.value, text: m.text, label: m.label })),
      ...(p.stress ? [{ value: p.stress.size, text: '', label: 'shock' }] : []),
    ],
    ran: p.answers ? [`portfolio:${p.scenario.primary}`] : [],
    context: { portfolio: p.context.source, benchmark: p.context.benchmark },
    hypothetical: (p.strategies || []).filter((s) => s.effect).map((s) => s.id),
    strategies: (p.strategies || []).length,
    writtenBy: p.synthesis?.by || 'rules',
    limits: p.limitations || [],
    charts: (p.components || []).map((c) => c.id || c),
    followUps: (p.actions || []).map((a) => a.question || a.label),
  };
}

/** The same from a finished research run. */
export function researchAnswer(run, evidence = []) {
  const claims = [
    run.executiveConclusion,
    ...(run.keyFindings || []).map((f) => ({
      ...f,
      text: f.text || `${f.title}. ${f.explanation}`,
    })),
    ...(run.analysis || []),
  ].filter(Boolean);
  return {
    headline: run.headline || null,
    text: claims
      .map((x) => x.text)
      .filter(Boolean)
      .join(' '),
    evidence,
    citations: [...new Set(claims.flatMap((x) => x.evidenceIds || x.markers || []))],
    figures: (run.analytics?.metrics || run.metrics || []).map((m) => ({
      value: m.value,
      text: String(m.text ?? m.value ?? ''),
      label: m.label,
    })),
    ran: (run.methodology?.plan?.tasks || []).map((t) => t.source),
    context: { subject: run.researchScope?.subject?.id || null },
    writtenBy: run.methodology?.deterministic ? 'rules' : 'model',
    limits: run.limitations || [],
    charts: (run.visualizations || []).map((v) => v.id),
    followUps: run.followUps || [],
  };
}

/**
 * @param {object} p
 *   cases, authorization, env
 *   runCase(case) => { answer, usage: { usd, requests } }   the pipeline (scripts supply it)
 *   review?({ system, user }) => { text, usage }            the reviewing model, optional
 *   onResult?(row)
 * @returns {{ rows, spentUsd, requests, stopped }}
 */
export async function runAnswerSuite({
  cases = ANSWER_CASES,
  authorization,
  env = process.env,
  runCase,
  review = null,
  onResult = () => {},
  now = Date.now,
}) {
  const rows = [];
  let spentUsd = 0;
  let requests = 0;
  const charge = (usage, step) => {
    spentUsd += Number(usage?.usd) > 0 ? Number(usage.usd) : ANSWER_STEPS[step].usd;
    requests += Number(usage?.requests) > 0 ? Number(usage.requests) : 1;
  };
  const done = (stopped) => ({
    rows,
    spentUsd: Number(spentUsd.toFixed(4)),
    requests,
    stopped,
    categories: summarizeCategories(rows),
  });
  const gate = (step) => stepGate({ env, authorization, step, spentUsd, requests, now: now() });
  for (const c of cases) {
    const g = gate(c.kind);
    if (!g.ok) return done(g.reason);
    let row;
    try {
      // eslint-disable-next-line no-await-in-loop -- one case at a time, so the limit is exact
      const { answer, usage } = await runCase(c);
      charge(usage, c.kind);
      let model = null;
      if (review && gate('review').ok) {
        // eslint-disable-next-line no-await-in-loop
        const r = await review(reviewPrompt(answer, c));
        charge(r.usage, 'review');
        model = parseReview(r.text);
      }
      row = {
        id: c.id,
        split: c.split || 'development',
        usage,
        answer,
        model,
        verdict: judge(answer, c, { model }),
      };
    } catch (e) {
      charge(null, c.kind);
      /* An outage says nothing about the answer. It is reported and not scored. */
      row = { id: c.id, infrastructure: String(e?.message || e).slice(0, 200), verdict: null };
    }
    rows.push(row);
    onResult(row);
  }
  return done(null);
}
