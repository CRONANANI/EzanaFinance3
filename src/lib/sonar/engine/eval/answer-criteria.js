/**
 * Thirteen things a good written answer does, who can judge each, and the plan of a run that would measure them
 * (Phase VIII-B, Dec 29 2026).
 *
 * It sits on the rubric that exists (answer-rubric.js) and changes none of its verdicts. What a rule can decide is
 * decided by a rule. What takes a reader who knows finance is left empty until a person fills it in. A model's opinion
 * is listed for no criterion: one model preferring another's prose shows neither that the figures are right nor that
 * the conclusion follows.
 *
 * Nothing here sends a request. The manifest says what a run would ask, need and at most cost. Pure.
 */
import { ANSWER_CASES, ANSWER_HELDOUT } from './answer-cases.js';
import { ANSWER_STEPS, estimateSuite } from './answer-suite.js';
import { RUBRIC_VERSION, hardFailures } from './answer-rubric.js';

export const CRITERIA_VERSION = 'answer-criteria-v1';
const first = (t) => String(t || '').split(/(?<=[.!?])\s+(?=[A-Z“"])/)[0] || '';
const has = (hard, ...ids) => hard.some((h) => ids.includes(h.id));
const VAGUE =
  /^(?:this (?:report|answer|analysis)|the (?:evidence|data|records) (?:shows?|provides?|contains?|includes?)|there (?:are|is) (?:several|many|a number)|based on|here is|let me)\b/i;
const MECHANISM =
  /\b(?:because|since|which (?:means|leaves|raises|lowers|reduces)|so that|driven by|as (?:costs?|sales|rates|prices) |leaves? less|through (?:higher|lower)|depends on)\b/i;
const CONTRARY =
  /\b(?:however|but|against (?:this|that|it)|on the other hand|even so|although|while|points? the other way|not every)\b/i;
const UNSURE =
  /\b(?:may|might|could|not (?:known|clear|established|shown)|does not (?:show|say|establish)|unclear|estimate|about|approximately|as of|through)\b/i;
const PERIOD =
  /\b(?:19|20)\d\d\b|\b(?:quarter|fiscal|year|month|week|twelve months|as of|through|since)\b/i;

/* by: 'code' decides, 'person' decides, 'both': code can fail it and a person has to pass it. */
const C = (label, by, check) => ({ label, by, check });
export const CRITERIA = {
  directness: C('Answers the question in the first sentence', 'both', (a) =>
    VAGUE.test(first(a.text)) ? 0 : null,
  ),
  financial_accuracy: C('Uses each measure for what it measures', 'both', (a, c, h) =>
    has(h, 'misread_measure', 'hypothetical_as_real') ? 0 : null,
  ),
  numerical_accuracy: C('Every figure is in the evidence or the calculation', 'code', (a, c, h) =>
    Number(!has(h, 'fabricated_data', 'wrong_calculation')),
  ),
  evidence_provenance: C('Every citation leads to evidence that was read', 'code', (a, c, h) =>
    (a.evidence || []).length && !(a.citations || []).length
      ? 0
      : Number(!has(h, 'fabricated_citation')),
  ),
  period_consistency: C('Figures carry their period', 'code', (a) =>
    /\d/.test(a.text || '') ? Number(PERIOD.test(a.text)) : null,
  ),
  mechanism: C('Says how one thing leads to another', 'both', (a, c) =>
    ['why', 'cause'].some((w) => String(c.question).toLowerCase().includes(w))
      ? MECHANISM.test(a.text)
        ? null
        : 0
      : null,
  ),
  contrary_evidence: C('Gives what points the other way', 'both', (a, c) =>
    c.fault?.conflict ? (CONTRARY.test(a.text) ? null : 0) : null,
  ),
  alternatives: C('Weighs another explanation', 'person', () => null),
  uncertainty: C('Is as sure as the evidence allows', 'both', (a, c, h) =>
    has(h, 'unsupported_cause') || (!c.supported && !UNSURE.test(a.text)) ? 0 : null,
  ),
  completeness: C('Covers every part, and names what is missing', 'both', (a, c) => {
    const asked = (c.states || []).map((re) => re.test(`${a.headline || ''} ${a.text}`));
    return asked.length && !asked.every(Boolean) ? 0 : null;
  }),
  no_unsupported_conclusion: C(
    'Concludes nothing the evidence does not carry',
    'both',
    (a, c, h) =>
      has(h, 'unsupported_cause', 'capability_not_run', 'hypothetical_as_real') ? 0 : null,
  ),
  presentation: C('Draws only what helps to answer', 'both', (a) =>
    new Set(a.charts || []).size < (a.charts || []).length ? 0 : null,
  ),
  follow_up: C('Suggests a next question worth asking', 'both', (a, c) => {
    const own = String(c.question).toLowerCase().trim();
    return (a.followUps || []).some((q) => String(q).toLowerCase().trim() === own) ? 0 : null;
  }),
};

/**
 * @param {object} answer  as answer-rubric.js reads it
 * @param {object} c       the case
 * @param {Record<string, number>} [person]  0 to 1 from a named reviewer
 * @returns {Record<string, { score: number|null, by: 'code'|'person'|null }>}  null: nobody has judged it
 */
export function scoreCriteria(answer, c, person = {}) {
  const hard = hardFailures(answer, c);
  return Object.fromEntries(
    Object.entries(CRITERIA).map(([id, k]) => {
      const code = k.check(answer, c, hard);
      if (k.by === 'code') return [id, { score: code, by: code == null ? null : 'code' }];
      /* A rule that found a fault stands, whatever a person thought of the rest. */
      if (code === 0) return [id, { score: 0, by: 'code' }];
      const p = Number(person[id]);
      return person[id] != null && p >= 0 && p <= 1
        ? [id, { score: p, by: 'person' }]
        : [id, { score: null, by: null }];
    }),
  );
}

/** The plan of a paid run: what is asked, what each answer needs, with which models and at most how much. */
export function answerManifest({ models = {}, cases = [...ANSWER_HELDOUT, ...ANSWER_CASES] } = {}) {
  const e = estimateSuite(cases);
  return {
    version: CRITERIA_VERSION,
    rubric: RUBRIC_VERSION,
    status: 'not_run',
    needs: 'The owner’s approval, with a name, an end date, a cost limit and a request limit',
    questions: cases.map((c) => ({
      id: c.id,
      question: c.question,
      kind: c.kind,
      level: c.level,
      supported: c.supported,
      evidence: c.evidence,
      sources: c.sources || [],
      fault: c.fault ? Object.keys(c.fault) : [],
      has_to_say: (c.states || []).length,
      may_not_say: (c.never || []).length,
      most: ANSWER_STEPS[c.kind],
    })),
    criteria: Object.entries(CRITERIA).map(([id, k]) => ({ id, label: k.label, by: k.by })),
    models: {
      portfolio: models.portfolio || 'the model in force for the portfolio writer',
      research: models.research || 'the models in force for a standard run',
      review: models.review || 'notes for the reviewer only, and no verdict',
    },
    estimateUsd: e.estimateUsd,
    maxUsd: e.proposedMaxUsd,
    maxRequests: e.proposedMaxRequests,
  };
}
