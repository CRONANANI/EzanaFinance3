/**
 * Sonar questions: what a finding allows a question to say (Dec 27 2026).
 *
 * A question can state something without anyone checking it. "Why is growth slowing?" says that
 * growth is slowing; a figure below its five-year average does not show that. Every finding has
 * a kind, and each kind supports some statements and not others:
 *
 *   observed        one value on one date ("cash is 40% of the account")
 *   historical      one value beside the same measure's own average
 *   cross_sectional one value beside other companies, holdings or a benchmark, same period
 *   period_change   two windows or dates of the same measure
 *   statistical     an estimate from a sample of returns
 *   trend           the same direction over several periods in a row
 *   hypothesis      something that could happen; the question must say "if" or "could"
 *   causal          a cause that was tested
 *
 * No finding today is a trend, a hypothesis or a cause: the pages register no figure that would
 * show one. The engine refuses a question that claims more than its finding (question-engine.js)
 * and the tests refuse the template. Pure and client-safe.
 */
export const KINDS = [
  'observed',
  'historical',
  'cross_sectional',
  'period_change',
  'statistical',
  'trend',
  'hypothesis',
  'causal',
];

const CONDITIONAL = /\b(if|when|could|would|might|can)\b/i;

/* [claim, words that make it, kinds that support it, a conditional makes it a hypothesis] */
export const CLAIMS = [
  [
    'trend',
    /\b(slowing|accelerat\w+|decelerat\w+|expan(sion|ding)|shrinking|improving|worsening|deteriorat\w+|eroding|trending|growing (faster|slower|more slowly)|keeps? (rising|falling))\b/i,
    ['trend'],
    false,
  ],
  [
    'change',
    /\b(changed|moved|rose|risen|rising|fell|fall|falling|declin\w+|dropp\w+|increas\w+|decreas\w+|losing|gaining|(lower|higher) than (a year|last|the month))\b/i,
    ['period_change', 'trend'],
    true,
  ],
  ['effect', /\b(affects?|affected|hurts?|hit|boosts?|caus\w+)\b/i, ['causal'], true],
];
/* No finding or dataset can support these: they need a standard Sonar does not have. */
export const NEVER = [
  ['judgement', /\btoo (big|large|small|much|heavily|closely|concentrated|dependent|expensive)\b/i],
  ['advice', /\b(should i|best (stocks?|time) to|guarantee\w*)\b/i],
  ['influence', /\b(corrupt\w*|brib\w+|buy(ing)? votes|influenc\w+)\b/i],
];

/** Why a question may not be asked about a finding of this kind, or null. */
export function claimProblem(text, kind = null) {
  const t = String(text || '').replace(/\{\w+\}/g, 'X');
  for (const [id, re] of NEVER) if (re.test(t)) return id;
  if (!kind) return null;
  for (const [id, re, kinds, conditional] of CLAIMS)
    if (re.test(t) && !kinds.includes(kind) && !(conditional && CONDITIONAL.test(t))) return id;
  return null;
}
