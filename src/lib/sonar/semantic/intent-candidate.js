/**
 * A trained reading of what a question asks, as a candidate (Jan 1 2027). OFFLINE ONLY.
 *
 * One small logistic model for each objective, over the ideas the planner already finds in a question
 * (research-intent.js CONCEPTS), fitted to questions a person labelled. It is trained by
 * scripts/sonar-intent-candidate.mjs and written to sonar-learning/candidates/ with the status `candidate`.
 *
 * Nothing that answers a question imports this file or reads that folder, and a test keeps it so. The rules in
 * research-intent.js decide. A candidate is turned on by a person, after questions nobody has tuned against,
 * and even then it may only add to a reading: never pick a figure, a company, a permission or a budget.
 *
 * A score is not a probability that has been calibrated. Pure.
 */
import { CONCEPTS, conceptsIn } from './research-intent.js';

export const FEATURES = [...Object.keys(CONCEPTS), 'person', 'holding'];
export const FEATURE_VERSION = `planner-ideas-v1-${FEATURES.length}`;

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const sigmoid = (x) => 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, x))));

/** The ideas in a question as ones and zeros, with a constant so that no question is all zeros. */
export function featuresOf(question, { names = [], ticker = null } = {}) {
  const ideas = conceptsIn(question, { names, ticker });
  return [...FEATURES.map((f) => (ideas.has(f) ? 1 : 0)), 1];
}

export function normalizeVector(x) {
  if (!Array.isArray(x) || !x.length || x.some((v) => !Number.isFinite(v)))
    throw new Error('Invalid feature vector');
  const norm = Math.hypot(...x);
  if (!Number.isFinite(norm) || norm === 0) throw new Error('Invalid vector norm');
  return x.map((v) => v / norm);
}

/** rows: { vector, labels, groupId, approved }. Only the training part is passed in. */
export function fitIntentCandidate(
  rows,
  labels,
  { epochs = 400, lr = 2, l2 = 0.002, featureVersion, modelVersion } = {},
) {
  if (
    !rows.length ||
    !labels.length ||
    new Set(labels).size !== labels.length ||
    !featureVersion ||
    !modelVersion ||
    !Number.isInteger(epochs) ||
    epochs < 1 ||
    epochs > 10000 ||
    !(lr > 0) ||
    !(l2 >= 0)
  )
    throw new Error('Invalid configuration');
  const d = rows[0].vector.length;
  const data = rows.map((r) => {
    if (
      r.approved !== true ||
      !r.groupId ||
      r.vector.length !== d ||
      !Array.isArray(r.labels) ||
      r.labels.some((y) => !labels.includes(y))
    )
      throw new Error('Unreviewed or invalid row');
    return { x: normalizeVector(r.vector), y: new Set(r.labels) };
  });
  const heads = labels.map((label) => {
    if (!data.some((r) => r.y.has(label)) || !data.some((r) => !r.y.has(label)))
      throw new Error(`Need positive and negative training examples: ${label}`);
    const w = Array(d).fill(0);
    let b = 0;
    for (let step = 0; step < epochs; step += 1) {
      const grad = Array(d).fill(0);
      let gb = 0;
      for (const row of data) {
        const err = sigmoid(dot(w, row.x) + b) - (row.y.has(label) ? 1 : 0);
        gb += err;
        for (let j = 0; j < d; j += 1) grad[j] += err * row.x[j];
      }
      for (let j = 0; j < d; j += 1) w[j] -= lr * (grad[j] / data.length + l2 * w[j]);
      b -= (lr * gb) / data.length;
    }
    return { label, w, b };
  });
  return { featureVersion, modelVersion, dimension: d, heads };
}

export function scoreIntentCandidate(model, vector, featureVersion) {
  if (featureVersion !== model.featureVersion || vector.length !== model.dimension)
    throw new Error('Feature schema mismatch');
  const x = normalizeVector(vector);
  return Object.fromEntries(model.heads.map((h) => [h.label, sigmoid(dot(h.w, x) + h.b)]));
}

/** Fails if one family of questions is in two parts of the data. */
export function ensureGroupIsolation(...splits) {
  const seen = new Map();
  splits.forEach((rows, index) =>
    rows.forEach((r) => {
      if (!r.groupId) throw new Error('Missing group ID');
      if (seen.has(r.groupId) && seen.get(r.groupId) !== index)
        throw new Error('Cross-split group leakage');
      seen.set(r.groupId, index);
    }),
  );
}
