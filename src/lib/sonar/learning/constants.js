/**
 * Sonar Continuous Learning Engine (SCLE): the fixed vocabulary (Dec 2026).
 *
 * A learning event moves through a fixed lifecycle. Only `active` lessons reach a research
 * run, and only through the compiled snapshot (snapshot.generated.js), so nothing a user
 * types, and nothing a model writes, changes what Sonar does until a person has reviewed it
 * and the champion-challenger gate has passed. See docs/sonar/learning/SCLE_ARCHITECTURE.md.
 */

export const SCLE_SCHEMA = 'scle-artifact-v1';

/** Lifecycle states, in order. */
export const STATES = [
  'captured',
  'extracted',
  'pending_validation',
  'under_evaluation',
  'approved',
  'staged',
  'active',
  'superseded',
  'rejected',
  'rolled_back',
];

/** Allowed transitions. Anything else is refused, so a lesson cannot jump from captured to
 *  active, and a rejected lesson cannot come back without a new event. */
export const TRANSITIONS = {
  captured: ['extracted', 'rejected'],
  extracted: ['pending_validation', 'rejected'],
  pending_validation: ['under_evaluation', 'rejected'],
  under_evaluation: ['approved', 'rejected'],
  approved: ['staged', 'rejected'],
  staged: ['active', 'rejected'],
  active: ['superseded', 'rolled_back'],
  superseded: [],
  rejected: [],
  rolled_back: ['staged'],
};

export function canTransition(from, to) {
  return Boolean(TRANSITIONS[from]?.includes(to));
}

/**
 * The seven knowledge layers. `universal` lives in code (principles.js) and is protected:
 * an artifact may not create or change it. `private` never enters the shared snapshot.
 */
export const LAYERS = [
  'universal',
  'scenario',
  'industry',
  'entity',
  'exemplar',
  'error_prevention',
  'private',
];
export const ARTIFACT_LAYERS = ['scenario', 'industry', 'entity', 'exemplar', 'error_prevention'];

/**
 * What kind of thing a lesson teaches (Phase IV-B). A financial correctness rule belongs in code
 * first (finance/interpretation.js, plan-check.js); its lesson only explains it to the writer.
 */
export const LESSON_CLASSES = [
  'financial_correctness',
  'methodology',
  'analytical_reasoning',
  'personalization',
];

/** Where a learning event came from. Only the first group may become shared knowledge. */
export const SHAREABLE_SOURCES = [
  'founder_correction',
  'reviewer_correction',
  'benchmark_failure',
  'regression',
  'evaluation_finding',
];
/** Never shared, whatever an artifact says (brief: private portfolios, personal financial
 *  information, private organisation research, council pitches, confidential documents,
 *  private conversations, credentials, personal data, restricted provider data). */
export const PRIVATE_SOURCES = [
  'user_portfolio',
  'personal_financial',
  'org_research',
  'council_pitch',
  'confidential_document',
  'private_conversation',
  'credentials',
  'personal_data',
  'restricted_provider_data',
  'user_feedback_unreviewed',
];

/** Bounds every retrieval and every effect a lesson can have on a run. */
export const BOUNDS = {
  maxLessonsPerRun: 6,
  maxContextChars: 2400,
  maxDomainBoost: 0.15,
  maxDomainBoostTotal: 0.2,
  maxAddedDomainScore: 0.45,
  maxAddedDomains: 2,
  maxChecklistItems: 10,
  maxGuards: 6,
  maxPatternLength: 160,
};

/** Entity lessons go stale: past this age they are dropped at retrieval. */
export const ENTITY_FRESHNESS_DAYS = 120;
