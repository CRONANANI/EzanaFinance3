/**
 * SCLE: the champion-challenger gate for lessons (Dec 2026).
 *
 * Champion: the plans Sonar makes with the currently active lessons. Challenger: the same
 * plans with the candidate lessons added. Each benchmark case is scored deterministically
 * (scorePlanCase) and the challenger is promoted only if:
 *   - it has no hard fail on any split (train, dev, held-out, control);
 *   - it is at least as good as the champion on dev and on held-out;
 *   - it changes nothing on the control cases (questions the lessons must not touch);
 *   - it improves the train split (it actually fixes the case it was learned from).
 * Held-out cases are never used to write or tune a lesson; the benchmark file marks them.
 *
 * This gate measures the plan and the instructions a run receives. Measuring the answers
 * themselves needs live model runs and is the job of the paid benchmark (admin model-bench),
 * which needs separate approval; see docs/sonar/learning/SCLE_ARCHITECTURE.md.
 */
import { planAdaptive } from '@/lib/sonar/adaptive/router';

export const GATE_VERSION = 'scle-gate-v1';

/** Resolves a benchmark file's shared term lists into each case. */
export function expandCases(bench) {
  return (bench.cases || []).map((c) => {
    const e = { ...(c.expect || {}) };
    if (e.forbiddenTermsFrom) e.forbiddenTerms = bench[e.forbiddenTermsFrom] || [];
    return { ...c, expect: e };
  });
}

export function scorePlanCase(plan, c) {
  const e = c.expect || {};
  const ctx = plan.learning?.context || '';
  const ids = new Set((plan.learning?.lessons || []).map((l) => l.id));
  const checks = [];
  const hard = [];
  const add = (id, pass, isHard = false) => {
    checks.push({ id, pass });
    if (!pass && isHard) hard.push(id);
  };
  if (e.scenarios) add('routed', e.scenarios.includes(plan.primaryScenario), true);
  if (e.executable != null) add('executable', plan.executable === e.executable, true);
  for (const id of e.lessonsInclude || []) add(`lesson:${id}`, ids.has(id));
  for (const id of e.lessonsExclude || []) add(`no-lesson:${id}`, !ids.has(id), true);
  if (e.noLessons) add('no_lessons', ids.size === 0, true);
  for (const p of e.checklistCovers || []) add(`covers:${p}`, new RegExp(p, 'i').test(ctx));
  for (const t of e.forbiddenTerms || [])
    add(`no-leak:${t}`, !new RegExp(`\\b${t}(s|es)?\\b`, 'i').test(ctx), true);
  if (e.industry) add('industry', plan.industry?.industry === e.industry);
  const passed = checks.filter((x) => x.pass).length;
  const score = checks.length ? passed / checks.length : 1;
  return { id: c.id, split: c.split, score: Number(score.toFixed(3)), hardFails: hard, checks };
}

function mean(xs) {
  return xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3)) : null;
}

function bySplit(results) {
  const out = {};
  for (const r of results) (out[r.split] ||= []).push(r);
  return Object.fromEntries(
    Object.entries(out).map(([k, rs]) => [
      k,
      {
        cases: rs.length,
        mean: mean(rs.map((r) => r.score)),
        hardFails: rs.flatMap((r) => r.hardFails.map((h) => `${r.id}:${h}`)),
      },
    ]),
  );
}

/**
 * @param {Array} cases benchmark cases
 * @param {{champion: object, challenger: object}} snapshots
 */
export function runGate(cases, { champion, challenger, now = new Date('2026-12-13T12:00:00Z') }) {
  const run = (snapshot) =>
    cases.map((c) => {
      const plan = planAdaptive(c.question, { now, learningSnapshot: snapshot });
      return {
        ...scorePlanCase(plan, c),
        scenario: plan.primaryScenario,
        lessons: (plan.learning?.lessons || []).map((l) => l.id),
      };
    });
  const champ = run(champion);
  const chall = run(challenger);
  const a = bySplit(champ);
  const b = bySplit(chall);
  const reasons = [];
  const challHard = chall.flatMap((r) => r.hardFails.map((h) => `${r.id}:${h}`));
  if (challHard.length) reasons.push(`challenger hard fails: ${challHard.join(', ')}`);
  for (const split of ['dev', 'heldout'])
    if (b[split] && a[split] && b[split].mean < a[split].mean)
      reasons.push(`${split} regressed ${a[split].mean} -> ${b[split].mean}`);
  const controlChanged = chall
    .filter((r) => r.split === 'control')
    .filter((r) => {
      const c = champ.find((x) => x.id === r.id);
      return c.scenario !== r.scenario || c.lessons.join() !== r.lessons.join();
    })
    .map((r) => r.id);
  if (controlChanged.length) reasons.push(`control cases changed: ${controlChanged.join(', ')}`);
  if (!(b.train && a.train && b.train.mean > a.train.mean))
    reasons.push('no improvement on the train case it was learned from');
  return {
    version: GATE_VERSION,
    passed: reasons.length === 0,
    reasons,
    champion: { snapshot: champion.version, splits: a },
    challenger: { snapshot: challenger.version, splits: b },
    cases: chall.map((r) => ({
      id: r.id,
      split: r.split,
      champion: champ.find((x) => x.id === r.id).score,
      challenger: r.score,
      scenario: r.scenario,
      lessons: r.lessons,
      failed: r.checks.filter((x) => !x.pass).map((x) => x.id),
    })),
  };
}
