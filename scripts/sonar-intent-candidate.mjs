/**
 * Trains the offline intent candidate (src/lib/sonar/semantic/intent-candidate.js) and writes it with its
 * results to sonar-learning/candidates/. No network, no model call, no stored question from a reader.
 *
 *   node --import ./scripts/register-sonar-loader.mjs scripts/sonar-intent-candidate.mjs [--write]
 *
 * Training: the development questions and the labelled examples below. Thresholds: the validation questions.
 * Regression: heldout-1, which was read before and is not independent. heldout-2 is locked and not opened here,
 * so independent quality is reported as not measured.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import {
  FEATURE_VERSION,
  ensureGroupIsolation,
  featuresOf,
  fitIntentCandidate,
  scoreIntentCandidate,
} from '../src/lib/sonar/semantic/intent-candidate.js';
import { readResearchIntent } from '../src/lib/sonar/semantic/research-intent.js';
import { DEVELOPMENT } from '../src/lib/sonar/engine/eval/routing/development.js';
import { VALIDATION_SET } from '../src/lib/sonar/engine/eval/routing/validation.js';
import { HELDOUT_1 } from '../src/lib/sonar/engine/eval/routing/heldout-1.js';

export const MODEL_VERSION = 'intent-candidate-2027-01-01';
/* Labelled in the owner's briefs of Dec 31 2026 and Jan 1 2027, as development examples. */
export const EXAMPLES = [
  ['Is Anthropic overvalued?', ['valuation']],
  ['Would a value investor touch Walmart?', ['valuation', 'fundamentals']],
  ['Am I paying up for Costco?', ['valuation']],
  ['What revenue would justify a $2T valuation?', ['valuation']],
  ['Can Tesla defend its valuation and current support?', ['valuation', 'technical']],
  ['Is Claude Pro overpriced?', []],
  ['What is Anthropic’s latest valuation?', ['valuation']],
  ['What moved ANT today?', ['price_move']],
  ['Compare Anthropic and OpenAI’s funding history', []],
  ['Build a DCF for a bank', ['valuation']],
  [
    'Is my portfolio too concentrated in richly valued growth stocks?',
    ['portfolio_diversification', 'valuation'],
  ],
  /* From the brief of Jan 1 2027: general questions about events and markets, which name no event. The label is
     the kind of question. What prices did is never a label. */
  ['How do wars impact gold?', ['macro']],
  ['How do geopolitical sanctions affect global natural gas?', ['macro']],
  ['What happens to copper during recessions?', ['macro']],
  ['Why did oil fall during a conflict?', ['macro']],
  ['Which commodities are most correlated with energy?', ['macro']],
  ['How do oil price shocks affect airlines?', ['macro']],
  ['How did wheat behave after trade disruptions?', ['macro']],
  ['What has Brent done this week?', ['price_move']],
  ['What if oil prices rise by 20%?', ['scenario_analysis']],
].map(([q, labels]) => ({ q, labels }));

const list = (x) => [].concat(x ?? []).filter(Boolean);
/* Where several readings are defensible, the first was written down as the one meant. */
const labelsOf = (c) => [...new Set([c.primary[0], ...list(c.also)].filter(Boolean))];
const rowOf = (q, labels, part) => ({
  q,
  labels,
  vector: featuresOf(q),
  groupId: `${part}:${q}`,
  approved: true,
});
const rowsOf = (cases, part) =>
  cases
    /* A follow-up means what the question before it meant, which the words alone do not say. */
    .filter((c) => c.q && !c.after && !c.ask && labelsOf(c).length)
    .map((c) => rowOf(c.q, labelsOf(c), part));

const score = (rows, label, says) => {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  for (const r of rows) {
    const yes = says(r);
    const is = r.labels.includes(label);
    if (yes && is) tp += 1;
    else if (yes) fp += 1;
    else if (is) fn += 1;
  }
  const p = tp + fp ? tp / (tp + fp) : null;
  const rec = tp + fn ? tp / (tp + fn) : null;
  const f1 = p && rec ? (2 * p * rec) / (p + rec) : 0;
  const two = (x) => (x == null ? null : Number(x.toFixed(2)));
  return { precision: two(p), recall: two(rec), f1: two(f1), falsePositives: fp, of: tp + fn };
};

export function train() {
  const training = [
    ...rowsOf(DEVELOPMENT, 'development'),
    ...EXAMPLES.map((e) => rowOf(e.q, e.labels, 'brief')),
  ];
  const seen = new Set(training.map((r) => r.q.toLowerCase()));
  const calibration = rowsOf(VALIDATION_SET, 'validation').filter(
    (r) => !seen.has(r.q.toLowerCase()),
  );
  const regression = rowsOf(HELDOUT_1, 'heldout-1').filter((r) => !seen.has(r.q.toLowerCase()));
  ensureGroupIsolation(training, calibration, regression);
  const count = (l) => training.filter((r) => r.labels.includes(l)).length;
  const labels = [...new Set(training.flatMap((r) => r.labels))]
    .filter((l) => count(l) >= 4)
    .sort();
  const model = fitIntentCandidate(
    training.map((r) => ({ ...r, labels: r.labels.filter((l) => labels.includes(l)) })),
    labels,
    { featureVersion: FEATURE_VERSION, modelVersion: MODEL_VERSION },
  );
  const scores = new Map(
    [...calibration, ...regression].map((r) => [
      r,
      scoreIntentCandidate(model, r.vector, FEATURE_VERSION),
    ]),
  );
  const thresholds = Object.fromEntries(
    labels.map((l) => {
      const best = Array.from({ length: 17 }, (_, i) => 0.1 + i * 0.05)
        .map((t) => ({ t, f1: score(calibration, l, (r) => scores.get(r)[l] >= t).f1 }))
        .sort((a, b) => b.f1 - a.f1 || Math.abs(a.t - 0.5) - Math.abs(b.t - 0.5))[0];
      return [l, Number(best.t.toFixed(2))];
    }),
  );
  const baseline = (r) => {
    const x = readResearchIntent(r.q, {});
    return [x.primary, ...x.secondary];
  };
  const results = Object.fromEntries(
    labels.map((l) => [
      l,
      {
        candidate: score(regression, l, (r) => scores.get(r)[l] >= thresholds[l]),
        rules: score(regression, l, (r) => baseline(r).includes(l)),
      },
    ]),
  );
  return {
    model,
    thresholds,
    results,
    sizes: [training, calibration, regression].map((x) => x.length),
  };
}

export function record() {
  const { model, thresholds, results, sizes } = train();
  const heads = model.heads.map((h) => ({
    label: h.label,
    w: h.w.map((x) => Number(x.toFixed(4))),
    b: Number(h.b.toFixed(4)),
  }));
  const weights = { ...model, heads };
  return {
    schema: 'intent-candidate-v1',
    status: 'candidate',
    activated: false,
    approvedBy: null,
    scope:
      'A second reading of the objective of a question, beside the rules. Not used in any answer.',
    createdAt: '2027-01-01',
    checksum: createHash('sha256').update(JSON.stringify(weights)).digest('hex').slice(0, 16),
    data: {
      training: {
        from: ['routing/development.js', 'brief of 2026-12-31', 'brief of 2027-01-01'],
        questions: sizes[0],
      },
      thresholds: { from: ['routing/validation.js'], questions: sizes[1] },
      regression: {
        from: ['routing/heldout-1.js'],
        questions: sizes[2],
        note: 'Read before this model existed. Not independent.',
      },
      independent: 'Not measured. routing/heldout-2.js is locked and was not opened.',
      privacy: 'Written questions only. No question, portfolio or correction of a reader.',
    },
    rollback: 'Delete this file. No answer depends on it.',
    thresholds,
    results,
    weights,
  };
}

if (process.argv[1]?.endsWith('sonar-intent-candidate.mjs')) {
  const r = record();
  for (const [l, x] of Object.entries(r.results))
    console.log(l.padEnd(28), 'candidate', x.candidate.f1, 'rules', x.rules.f1, `(${x.rules.of})`);
  if (process.argv.includes('--write')) {
    mkdirSync('sonar-learning/candidates', { recursive: true });
    writeFileSync(
      'sonar-learning/candidates/2027-01-01-research-intent.json',
      `${JSON.stringify(r, null, 1)}\n`,
    );
  }
}
