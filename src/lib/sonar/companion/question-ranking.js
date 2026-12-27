/**
 * Sonar questions: how eligible questions are ordered (Dec 27 2026).
 *
 * Eligibility is decided first and separately (question-engine.js): a question Sonar cannot
 * answer, or the reader's plan does not include, never reaches this file. What is left is
 * scored as a weighted sum of the dimensions below, each from 0 to 1. The score orders questions
 * on one page. It is not a probability that the reader will find one useful.
 *
 * Change the weights by adding a version, so an analytics row or a report says which order it
 * was made under.
 */
export const RANKING_CONFIGS = {
  'question-ranking-v1': {
    weights: {
      signal: 34, // the question is about a finding on the page
      materiality: 22, // how far that finding is past its threshold
      entity: 6, // it names what the reader has selected
      page: 8, // written for this page, not borrowed from a related one
      level: 6, // written for this level alone
      completeness: 5, // how much of the portfolio or window the figure covers
      freshness: 5, // how recent it is
      capability: 6, // how directly Sonar computes the answer
      usefulness: 8, // measured usefulness; the middle until there is enough of it
      editorial: 4, // the order the family lists its questions in
    },
    /* Shown earlier in this session: behind everything not yet shown. */
    seenPenalty: 1000,
    /* Taken off for each question already chosen with the same objective, signal or finding. */
    repeatObjective: 26,
    repeatSignal: 18,
    repeatCategory: 8,
    /* No two questions share more than this part of their words. */
    maxSimilarity: 0.75,
    maxPerSignal: 5,
    borrowedUntil: 5,
    levelShare: { 1: 1, 2: 0, 3: 0 },
  },
  /* Phase III. What changed, and what it answers in the generated output of v1:
     - `level` counts for more and is graded, because questions written for all three levels kept
       taking the places of questions written for one;
     - `connect` is new: a comparison of two datasets the page can support;
     - `editorial` fell, since it ranked generic questions above specific ones;
     - at most two questions rest on one finding, and a question borrowed from a related page
       only fills the first three places, so a page with three good questions shows three. */
  'question-ranking-v2': {
    weights: {
      signal: 32,
      materiality: 20,
      entity: 6,
      page: 8,
      level: 10,
      connect: 4,
      completeness: 4,
      freshness: 4,
      capability: 4,
      usefulness: 6,
      editorial: 2,
    },
    seenPenalty: 1000,
    repeatObjective: 24,
    repeatSignal: 22,
    repeatCategory: 8,
    maxSimilarity: 0.75,
    maxPerSignal: 2,
    borrowedUntil: 3,
    levelShare: { 1: 1, 2: 0.4, 3: 0 },
  },
};
export const RANKING_VERSION = 'question-ranking-v2';
export const RANKING = RANKING_CONFIGS[RANKING_VERSION];

/* How directly the evidence kind answers: a calculation, a composed calculation, a source read. */
const CAPABILITY = { portfolio: 1, council: 1, composer: 0.9, source: 0.8 };

/** Every dimension of one eligible question, 0 to 1. */
export function dimensions({
  template: t,
  order = 0,
  signal = null,
  usefulness = null,
  config = RANKING,
}) {
  return {
    /* Written about this finding, or a general question it makes more relevant. */
    signal: signal ? (t.signal ? 1 : 0.5) : 0,
    materiality: signal ? signal.materiality : 0,
    entity: t.needs.includes('company') || t.needs.includes('country') || signal?.entity ? 1 : 0,
    page: t.borrowed ? 0 : 1,
    level: config.levelShare[t.levels.length] ?? 0,
    connect: t.pair ? 1 : 0,
    completeness: signal ? signal.coverage : 0.5,
    freshness: signal ? signal.freshness : 0.5,
    capability: CAPABILITY[t.evidence.split(':')[0]] ?? CAPABILITY.source,
    usefulness: usefulness == null ? 0.5 : usefulness,
    editorial: 1 / (1 + order / 4),
  };
}

export function scoreOf(dims, config = RANKING) {
  return Object.entries(config.weights).reduce((n, [k, w]) => n + w * (dims[k] || 0), 0);
}
