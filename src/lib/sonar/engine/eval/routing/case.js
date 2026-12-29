/**
 * One routing question and what a correct reading of it is (Phase IV-B, Dec 27 2026).
 *
 *   q         the question
 *   cat       the kind of difficulty it tests (CATEGORIES)
 *   primary   acceptable primary objectives (semantic/research-intent.js OBJECTIVES); more than
 *             one where more than one method is defensible
 *   also      objectives the reading must contain besides the primary one
 *   entity    a ticker, 'portfolio', 'sector', 'market', or null when nothing is named
 *   level     acceptable research levels (capabilities/levels.js)
 *   sources   sources the plan must contain (company questions)
 *   limit     the missing capability the reading must name, or null
 *   ask       true when asking the reader what they mean is right
 *   after     what the previous turn was about: { question, ticker, subject, person }
 *   page      the page the reader is on: { portfolio } or { ticker }
 *
 * Expectations are written before the first run. Pure data.
 */
export const CATEGORIES = [
  'paraphrase',
  'short',
  'informal',
  'advanced',
  'compound',
  'follow_up',
  'ambiguous_entity',
  'named_dataset',
  'unsupported',
  'false_premise',
  'page_aware',
  'method_change',
  'indirect',
];

export const c = (cat, q, primary, entity, level, more = {}) => ({
  q,
  cat,
  primary: [].concat(primary),
  entity,
  level: [].concat(level),
  also: [],
  sources: [],
  limit: null,
  ask: false,
  after: null,
  page: null,
  ...more,
});

export const NVDA = (question, more = {}) => ({
  question,
  ticker: 'NVDA',
  subject: 'NVIDIA',
  ...more,
});
export const MOCK = { portfolio: { source: 'mock', benchmark: 'SPY', period: '6M' } };
