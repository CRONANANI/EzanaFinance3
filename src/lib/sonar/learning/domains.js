/**
 * What a lesson can improve, and how much it could break (Phase VIII, Dec 29 2026).
 *
 * Thirteen learning domains. A result in one says nothing about another: a source that answered fast did not
 * make an answer right, a reader who liked it did not check it, and a clear chart does not prove its method.
 * `shows` is the only kind of evidence that counts for a domain, and `notFrom` is what is often mistaken for it.
 *
 * Impact decides what has to be proven first. Access, prices and spending are never learned at all. Pure.
 */
export const DOMAINS_VERSION = 'learning-domains-v1';
const D = (label, shows, notFrom) => ({ label, shows, notFrom });
export const LEARNING_DOMAINS = {
  semantic_understanding: D(
    'Understanding the question',
    'questions whose expected reading was written first',
    'a finished answer',
  ),
  entity_resolution: D(
    'Finding who it is about',
    'names whose company is known beforehand',
    'an answer that names a company',
  ),
  objective_selection: D(
    'Choosing what to establish',
    'questions whose expected objective was written first',
    'a sure-sounding answer',
  ),
  capability_selection: D(
    'Choosing the methods',
    'questions whose needed methods were written first',
    'more methods used',
  ),
  research_planning: D(
    'Planning the research',
    'plans checked against the evidence a question needs',
    'fewer rounds alone',
  ),
  evidence_acquisition: D(
    'Getting the evidence',
    'sources read, empty or failed over comparable runs',
    'the accuracy of what a source says',
  ),
  dataset_readiness: D(
    'Knowing what the data can carry',
    'coverage counted in the dataset itself',
    'a job that ran',
  ),
  financial_methodology: D(
    'Financial method',
    'figures worked out by hand and matched by code',
    'readers’ approval',
  ),
  relationship_analysis: D(
    'Relating two figures',
    'pairs with a known answer',
    'two figures that moved together',
  ),
  research_synthesis: D(
    'Writing the conclusion',
    'answers a person reviewed against their evidence',
    'length or confidence',
  ),
  adaptive_presentation: D(
    'Showing the answer',
    'dashboards checked against their figures',
    'how an answer looks',
  ),
  conversation_continuity: D(
    'Following a conversation',
    'follow-ups whose subject is known beforehand',
    'long conversations',
  ),
  personal_preferences: D(
    'One reader’s preferences',
    'what that reader set',
    'what other readers do',
  ),
};

/** From the least to the most a mistake could cost. `needs` is checked by evaluation.js. */
const I = (label, level, needs) => ({ label, level, needs });
export const IMPACTS = {
  personalization: I('Personal preference', 'low', ['no_fact_changed']),
  presentation: I('Presentation', 'low', ['no_fact_changed', 'contracts_hold']),
  interpretation: I('How a question is read', 'medium', ['heldout', 'control', 'no_fact_changed']),
  capability: I('Which methods are chosen', 'medium', [
    'heldout',
    'control',
    'plan_limits',
    'no_fact_changed',
  ]),
  acquisition: I('Which evidence is read', 'medium', [
    'heldout',
    'control',
    'plan_limits',
    'entitlements',
  ]),
  synthesis: I('How a conclusion is written', 'medium', [
    'heldout',
    'control',
    'no_fact_changed',
    'written_answers',
  ]),
  methodology: I('Financial method', 'high', [
    'heldout',
    'control',
    'calculations',
    'provenance',
    'periods',
    'known_dates',
  ]),
  calculation: I('Financial calculation', 'high', [
    'calculations',
    'provenance',
    'periods',
    'denominators',
  ]),
  access: I('Security and access', 'forbidden', []),
};
/** Never learned, by anyone's approval of a lesson. These change only as security or commercial work. */
export const NEVER_LEARNED = [
  'authentication',
  'authorization',
  'row level security',
  'subscriptions',
  'licences',
  'spending limits',
];

/** The impact a lesson in a domain has at the least. A reviewer can raise it and never lower it. */
const LEAST = {
  semantic_understanding: 'interpretation',
  entity_resolution: 'interpretation',
  objective_selection: 'interpretation',
  capability_selection: 'capability',
  research_planning: 'capability',
  evidence_acquisition: 'acquisition',
  dataset_readiness: 'acquisition',
  financial_methodology: 'methodology',
  relationship_analysis: 'methodology',
  research_synthesis: 'synthesis',
  adaptive_presentation: 'presentation',
  conversation_continuity: 'interpretation',
  personal_preferences: 'personalization',
};
const LEVELS = ['low', 'medium', 'high', 'forbidden'];
const above = (a, b) => LEVELS.indexOf(IMPACTS[a].level) >= LEVELS.indexOf(IMPACTS[b].level);
export const leastImpact = (domain) => LEAST[domain] || null;
export function impactOf(domain, asked = null) {
  const least = LEAST[domain];
  if (!least) return null;
  return asked && IMPACTS[asked] && above(asked, least) ? asked : least;
}

const FORBIDDEN =
  /\b(?:log ?in|sign[- ]?in|password|two[- ]step|auth(?:entication|ori[sz]ation)?|permissions?|roles?|rls|row[- ]level|entitle\w*|subscription|plan (?:limit|gate)s?|licen[cs]\w*|paywall|spending (?:limit|cap)s?|budget (?:limit|cap)s?|rate limit)\b/i;
/** Whether a proposed change touches something that is never learned. */
export const touchesForbidden = (text) => FORBIDDEN.test(String(text || ''));
