/**
 * The ways research can be weak, in one vocabulary (Phase VIII, Dec 29 2026).
 *
 * Three questions are kept apart for each: what went wrong, how sure that is, and whether it was a failure at all.
 *
 *   confirmed    code proved it (a corrected denominator), or a person reviewed it
 *   suspected    a sign that something may be wrong. It may also be right
 *   source       the data does not exist, or did not answer. Reasoning did not fail
 *   access       the reader's plan leaves it out. Nothing failed
 *
 * A count of suspicions never adds up to a confirmed error. Pure.
 */
export const WEAKNESS_VERSION = 'weakness-v1';
export const CERTAINTY = {
  confirmed: 'Confirmed',
  suspected: 'Suspected',
  source: 'Limit of the source',
  access: 'Not in the reader’s plan',
};
const W = (label, domain) => ({ label, domain });
export const WEAKNESSES = {
  wrong_primary_objective: W('Wrong main objective', 'objective_selection'),
  missing_secondary_objective: W('A part of the question was missed', 'objective_selection'),
  wrong_entity: W('Wrong company or person', 'entity_resolution'),
  wrong_universe: W('Wrong group of companies', 'entity_resolution'),
  wrong_period: W('Wrong period', 'research_planning'),
  needless_clarification: W('Asked back without need', 'semantic_understanding'),
  missing_clarification: W('Should have asked back', 'semantic_understanding'),
  needless_event: W('Asked for an event the question did not need', 'semantic_understanding'),
  incomplete_plan: W('The plan left out a part of the research', 'research_planning'),
  wrong_capability: W('Wrong method chosen', 'capability_selection'),
  missing_capability: W('A needed method was not chosen', 'capability_selection'),
  needless_dataset: W('Read data it did not need', 'evidence_acquisition'),
  substituted_evidence: W('Put other evidence in its place', 'evidence_acquisition'),
  unread_source: W('A source that bears on it was not read', 'evidence_acquisition'),
  evidence_withheld: W('Good evidence dropped because another part failed', 'evidence_acquisition'),
  thin_evidence: W('Too little evidence', 'evidence_acquisition'),
  missing_dataset: W('The dataset does not exist here', 'evidence_acquisition'),
  stale_evidence: W('Evidence too old for the question', 'evidence_acquisition'),
  duplicate_evidence: W('One record counted as two', 'relationship_analysis'),
  unsupported_exposure: W('Company exposure without support', 'relationship_analysis'),
  missing_materiality: W('Did not say how large it is', 'research_synthesis'),
  misleading_number: W('A right figure that misleads', 'research_synthesis'),
  incompatible_figures: W('Figures that cannot be compared', 'relationship_analysis'),
  wrong_denominator: W('Share of the wrong thing', 'financial_methodology'),
  wrong_method: W('Wrong calculation', 'financial_methodology'),
  unsupported_cause: W('Cause claimed without support', 'research_synthesis'),
  missing_contrary: W('Contrary evidence left out', 'research_synthesis'),
  unsupported_conclusion: W('Conclusion without support', 'research_synthesis'),
  incomplete_answer: W('Answer left something out', 'research_synthesis'),
  poor_presentation: W('Badly shown', 'adaptive_presentation'),
  wrong_visual: W('Led with the wrong chart', 'adaptive_presentation'),
  wrong_order: W('The parts that matter most came last', 'adaptive_presentation'),
  unsupported_visual: W('A chart the data could not support', 'adaptive_presentation'),
  poor_layout: W('Empty or crowded space', 'adaptive_presentation'),
  repeated_information: W('Said the same thing twice', 'adaptive_presentation'),
  lost_context: W('Lost the conversation', 'conversation_continuity'),
  carried_context: W(
    'Kept something from before that no longer applied',
    'conversation_continuity',
  ),
  restricted_by_plan: W('Left out by the plan', 'evidence_acquisition'),
};

/* What a stored run or a check can show, and how sure that makes it. The signals are learning/candidates.js. */
const S = (weakness, certainty) => ({ weakness, certainty });
export const SIGNAL_WEAKNESS = {
  correction: S('unsupported_conclusion', 'confirmed'),
  wrong_denominator: S('wrong_denominator', 'confirmed'),
  unread: S('wrong_primary_objective', 'suspected'),
  tentative: S('wrong_primary_objective', 'suspected'),
  ambiguous: S('missing_secondary_objective', 'suspected'),
  asked_back: S('needless_clarification', 'suspected'),
  wrong_capability: S('wrong_capability', 'suspected'),
  second_round: S('missing_capability', 'suspected'),
  part_open: S('missing_secondary_objective', 'suspected'),
  wasted_request: S('needless_dataset', 'suspected'),
  unmet_gap: S('thin_evidence', 'suspected'),
  thin_group: S('thin_evidence', 'source'),
  unlike_periods: S('incompatible_figures', 'suspected'),
  unmatched_managers: S('thin_evidence', 'source'),
  not_offered: S('missing_dataset', 'source'),
  failed: S('thin_evidence', 'source'),
  empty: S('thin_evidence', 'source'),
  not_opened: S('thin_evidence', 'source'),
  restricted: S('restricted_by_plan', 'access'),
  calculation_failed: S('wrong_method', 'confirmed'),
  no_contrary: S('missing_contrary', 'suspected'),
  cut: S('incomplete_answer', 'confirmed'),
  no_text: S('incomplete_answer', 'confirmed'),
  not_drawn: S('poor_presentation', 'suspected'),
};
/* A reader's words are a sign to look at. Only a person who has checked can confirm what they point to. */
export const FEEDBACK_WEAKNESS = {
  misunderstood: 'wrong_primary_objective',
  incorrect_finding: 'unsupported_conclusion',
  incorrect_calculation: 'wrong_method',
  incomplete: 'incomplete_answer',
  missing_relationship: 'missing_capability',
  irrelevant_source: 'needless_dataset',
  outdated_evidence: 'stale_evidence',
  insufficient_depth: 'incomplete_answer',
  too_detailed: 'poor_presentation',
  unhelpful_chart: 'wrong_visual',
};

/** @returns {{ weakness, label, domain, certainty, certaintyLabel }|null} */
export function classify(signal) {
  const s = SIGNAL_WEAKNESS[signal];
  if (!s) return null;
  const w = WEAKNESSES[s.weakness];
  return { ...s, label: w.label, domain: w.domain, certaintyLabel: CERTAINTY[s.certainty] };
}
/** Only these can lead to a lesson. A missing dataset or a plan is not something to learn a way around. */
export const teaches = (certainty) => certainty === 'confirmed' || certainty === 'suspected';
