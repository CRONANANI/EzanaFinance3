/**
 * SCLE: the champion-challenger gate for portfolio lessons (Dec 2026).
 *
 * Portfolio questions are answered by their own engine (src/lib/sonar/portfolio), not by
 * planAdaptive, so src/lib/sonar/learning/gate.js cannot score them. This gate runs the same
 * comparison through that engine: every case is a real question, or several in a row, asked of
 * a synthetic portfolio, first with the current lessons (champion) and then with the
 * candidates added (challenger).
 *
 * Each check belongs to one dimension, so a report says what was tested and not only a score:
 *   intent, tools, calculation, synthesis, strategies, components, continuity, unsupported,
 *   freshness, privacy, lessons.
 *
 * What a lesson can change is the method text the interpretation step reads. It can never
 * change a figure, a strategy or a component, and `calculation` holds it to that: the two
 * runs must return identical payloads.
 *
 * No model is called. The interpretation step is tested with a reply that follows the rules
 * and one that does not. Judging what a live model writes needs a paid run and approval.
 */
import { stableJson } from '@/lib/sonar/learning/schema';
import { portfolioIntent } from '@/lib/sonar/portfolio/intent';
import { planPortfolio } from '@/lib/sonar/portfolio/plan';
import { synthesisInput, synthesize } from '@/lib/sonar/portfolio/synthesis';
import { asPrevious, runSynthetic } from '@/lib/sonar/dev/portfolio-run';
import { PORTFOLIOS, REFERENCE } from '@/lib/sonar/dev/portfolio-fixtures';

export const PORTFOLIO_GATE_VERSION = 'scle-portfolio-gate-v1';
const NOW = new Date('2026-12-26T12:00:00Z');
const PAGE = { portfolio: { source: 'mock', benchmark: 'SPY', period: '6M' } };
const account = (id) => (id === 'reference' ? REFERENCE() : PORTFOLIOS[id]());
const wordsOf = (p) =>
  [p.headline, ...(p.summary || []), ...(p.limitations || []), p.freshness?.note]
    .filter(Boolean)
    .join(' ');

/** Every number shown must be finite, and weights must add up. */
function calculationErrors(p) {
  const bad = [];
  for (const m of p.metrics || [])
    if (typeof m.value === 'number' && !Number.isFinite(m.value)) bad.push(`metric ${m.id}`);
  for (const s of p.strategies || []) {
    const a = s.allocation;
    if (!a) continue;
    const total = a.rows.reduce((x, r) => x + r.account.proposed, 0) + a.cash.account.proposed;
    if (Math.abs(total - 1) > 1e-4) bad.push(`${s.id} adds to ${total}`);
  }
  return bad;
}

async function synthesisErrors(p, plan) {
  if (p.status !== 'ok' || plan.path !== 'analyst' || !p.facts?.length) return null;
  const f = p.facts[0];
  const reply = (text, id) => async () => ({
    answer: JSON.stringify({
      headline: 'What the figures show',
      paragraphs: [{ text, facts: [id] }],
      strategies: [],
      wouldChange: '',
    }),
  });
  const good = await synthesize(p, plan, {
    complete: reply(`${f.label} is ${f.text}.`, f.id),
  });
  const bad = await synthesize(p, plan, {
    complete: reply(`${f.label} is 87.65%.`, f.id),
  });
  const errs = [];
  if (good.synthesis.by !== 'model') errs.push('refused a grounded sentence');
  if (bad.synthesis.by !== 'rules') errs.push('accepted an invented figure');
  return errs;
}

/** Runs one case (one or more questions) with one snapshot. */
async function runCase(c, snapshot, artifactTerms) {
  const checks = [];
  const add = (dimension, id, pass, hard = true) =>
    checks.push({ dimension, id, pass: Boolean(pass), hard });
  const turns = c.turns || [{ question: c.question, expect: c.expect || {} }];
  let previous = null;
  let first = null;
  const lessons = [];
  const payloads = [];
  for (const [i, t] of turns.entries()) {
    const e = t.expect || {};
    const at = turns.length > 1 ? `turn ${i + 1} ` : '';
    if (e.notPortfolio) {
      add('intent', `${at}stays out of the portfolio path`, !portfolioIntent(t.question, null));
      continue;
    }
    const acc = account(t.fixture || c.fixture);
    if (t.sell) for (const x of acc.book.positions) if (x.ticker === t.sell) x.quantity /= 2;
    const page =
      c.page === undefined
        ? { ...PAGE, portfolio: { ...PAGE.portfolio, source: acc.book.source } }
        : c.page;
    const { payload: p } = runSynthetic(t.question, acc, {
      page,
      previous,
      drop: t.drop || c.drop || [],
    });
    if (!p) {
      add('intent', `${at}recognised as a portfolio question`, false);
      break;
    }
    const intent = portfolioIntent(t.question, page, previous);
    const plan = planPortfolio(t.question, intent, { snapshot, now: NOW });
    const words = wordsOf(p);
    const ids = (p.strategies || []).map((s) => s.id);
    payloads.push(p);

    if (e.scenario) add('intent', `${at}scenario ${e.scenario}`, p.scenario.primary === e.scenario);
    if (e.goals)
      add(
        'intent',
        `${at}goals ${e.goals}`,
        e.goals.every((g) => p.objectives.goals.includes(g)),
      );
    if (e.keep)
      add(
        'intent',
        `${at}keeps ${e.keep}`,
        e.keep.every((k) => p.objectives.keep.some((x) => x.kind === k)),
      );
    if (e.path) add('tools', `${at}${e.path} path`, plan.path === e.path);
    for (const x of e.tools || [])
      add(
        'tools',
        `${at}uses ${x}`,
        plan.tools.some((y) => y.id === x),
      );
    add(
      'calculation',
      `${at}figures are finite and allocations add up`,
      !calculationErrors(p).length,
    );
    const syn = await synthesisErrors(p, plan);
    if (syn) add('synthesis', `${at}grounded sentences only`, !syn.length);
    for (const x of e.strategiesInclude || [])
      add('strategies', `${at}offers ${x}`, ids.includes(x));
    for (const x of e.strategiesExclude || [])
      add('strategies', `${at}does not offer ${x}`, !ids.includes(x));
    if (e.minStrategies != null)
      add('strategies', `${at}at least ${e.minStrategies}`, ids.length >= e.minStrategies);
    if (e.maxStrategies != null)
      add('strategies', `${at}at most ${e.maxStrategies}`, ids.length <= e.maxStrategies);
    if (e.lowersVolatility)
      add(
        'strategies',
        `${at}each option lowered volatility`,
        ids.length && p.strategies.every((s) => s.effect?.volatility.change < 0),
      );
    if (e.leavesAlone)
      add(
        'strategies',
        `${at}leaves ${e.leavesAlone} alone`,
        p.strategies.every((s) => !s.allocation?.reduced.some((x) => e.leavesAlone.includes(x))),
      );
    if (e.maxCash != null)
      add(
        'strategies',
        `${at}cash limit kept`,
        p.strategies.every(
          (s) => !s.allocation || s.allocation.cash.account.proposed <= e.maxCash + 1e-6,
        ),
      );
    for (const x of e.components || [])
      add('components', `${at}shows ${x}`, p.components.includes(x));
    for (const x of e.componentsExclude || [])
      add('components', `${at}does not show ${x}`, !p.components.includes(x));
    if (e.noCorrelation)
      add(
        'calculation',
        `${at}no correlation from too little history`,
        !p.metrics.some((m) => m.id === 'correlation' || m.id === 'beta'),
      );
    if (e.answers != null)
      add('unsupported', `${at}says whether it answers`, p.answers === e.answers);
    if (e.answers === false) {
      add(
        'unsupported',
        `${at}no strategies or figures in place of an answer`,
        !ids.length && !p.metrics.length,
      );
      add(
        'unsupported',
        `${at}offers a question it can answer`,
        (p.actions || []).some((a) => a.question && portfolioIntent(a.question, PAGE)),
      );
    }
    if (e.sameStrategies) {
      const shape = (q) =>
        stableJson(q.strategies.map((s) => [s.id, s.rules, s.candidates.map((k) => k.ticker)]));
      add(
        'continuity',
        `${at}the same strategies, limits and funds`,
        first && shape(p) === shape(first),
      );
    }
    if (e.carried) add('continuity', `${at}carried from the last answer`, p.carried);
    if (e.changed != null)
      add(
        'continuity',
        `${at}says holdings changed: ${e.changed}`,
        Boolean(p.changed) === e.changed,
      );
    if (e.behind)
      add(
        'freshness',
        `${at}names ${e.behind}`,
        e.behind.every((x) => (p.freshness.behind || []).includes(x) && words.includes(x)),
      );
    if (e.valuedAt)
      add('freshness', `${at}valued at ${e.valuedAt}`, p.freshness.valuedAt === e.valuedAt);
    for (const x of e.says || []) add('intent', `${at}says "${x}"`, words.includes(x));
    for (const x of e.saysNot || []) add('intent', `${at}does not say "${x}"`, !words.includes(x));
    if (p.status === 'ok') {
      const sent = synthesisInput(p, plan);
      add(
        'privacy',
        `${at}no money, quantity or identity in the model input`,
        !/\$\s?\d/.test(sent) &&
          !/user_?id|org_?id|bookKey|startingCash/i.test(sent) &&
          !acc.book.positions.some(
            (x) => sent.includes(String(x.quantity)) && String(x.quantity).length > 5,
          ),
      );
    }
    const got = (plan.learning?.lessons || []).map((l) => l.id);
    lessons.push(...got);
    const ctx = plan.learning?.context || '';
    for (const x of e.lessonsInclude || [])
      add('lessons', `${at}lesson ${x}`, got.includes(x), false);
    for (const x of e.lessonsExclude || []) add('lessons', `${at}no lesson ${x}`, !got.includes(x));
    for (const term of artifactTerms)
      add(
        'privacy',
        `${at}no case term "${term}" in the lesson text`,
        !new RegExp(`\\b${term}\\b`, 'i').test(ctx),
      );
    first ||= p;
    previous = asPrevious(JSON.parse(JSON.stringify(p)));
  }
  const passed = checks.filter((x) => x.pass).length;
  return {
    id: c.id,
    split: c.split,
    score: checks.length ? Number((passed / checks.length).toFixed(3)) : 1,
    hardFails: checks.filter((x) => !x.pass && x.hard).map((x) => `${x.dimension}: ${x.id}`),
    checks,
    lessons: [...new Set(lessons)],
    payloads: JSON.stringify(payloads),
  };
}

const mean = (xs) =>
  xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3)) : null;
const group = (rows, key) => {
  const out = {};
  for (const r of rows) (out[r[key]] ||= []).push(r);
  return out;
};
const bySplit = (rs) =>
  Object.fromEntries(
    Object.entries(group(rs, 'split')).map(([k, v]) => [
      k,
      {
        cases: v.length,
        mean: mean(v.map((r) => r.score)),
        hardFails: v.flatMap((r) => r.hardFails.map((h) => `${r.id}: ${h}`)),
      },
    ]),
  );

/**
 * The rules of promotion are the ones in learning/gate.js: no hard fail anywhere, dev and
 * held-out no worse, controls unchanged, the training case better.
 */
export async function runPortfolioGate(bench, { champion, challenger, specificTerms = [] }) {
  const run = async (snapshot) => {
    const out = [];
    for (const c of bench.cases) out.push(await runCase(c, snapshot, specificTerms));
    return out;
  };
  const champ = await run(champion);
  const chall = await run(challenger);
  const a = bySplit(champ);
  const b = bySplit(chall);
  const reasons = [];
  const hard = chall.flatMap((r) => r.hardFails.map((h) => `${r.id}: ${h}`));
  if (hard.length) reasons.push(`hard fails: ${hard.join('; ')}`);
  for (const split of ['dev', 'heldout'])
    if (b[split] && b[split].mean < a[split].mean)
      reasons.push(`${split} regressed ${a[split].mean} -> ${b[split].mean}`);
  const moved = chall.filter((r, i) => r.payloads !== champ[i].payloads).map((r) => r.id);
  if (moved.length) reasons.push(`a lesson changed a calculated answer: ${moved.join(', ')}`);
  const touched = chall
    .filter((r, i) => r.split === 'control' && r.lessons.join() !== champ[i].lessons.join())
    .map((r) => r.id);
  if (touched.length) reasons.push(`control cases changed: ${touched.join(', ')}`);
  if (!(b.train?.mean > a.train?.mean))
    reasons.push('no improvement on the train case it was learned from');
  const dims = group(
    chall.flatMap((r) => r.checks),
    'dimension',
  );
  return {
    version: PORTFOLIO_GATE_VERSION,
    passed: reasons.length === 0,
    reasons,
    dimensions: Object.fromEntries(
      Object.entries(dims)
        .sort(([x], [y]) => x.localeCompare(y))
        .map(([k, v]) => [k, { checks: v.length, passed: v.filter((x) => x.pass).length }]),
    ),
    champion: { snapshot: champion.version, splits: a },
    challenger: { snapshot: challenger.version, splits: b },
    cases: chall.map((r, i) => ({
      id: r.id,
      split: r.split,
      champion: champ[i].score,
      challenger: r.score,
      lessons: r.lessons,
      failed: r.checks.filter((x) => !x.pass).map((x) => `${x.dimension}: ${x.id}`),
    })),
  };
}
