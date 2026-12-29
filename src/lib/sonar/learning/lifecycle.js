/**
 * The life of a lesson, from a pattern to its end (Phase VIII, Dec 29 2026).
 *
 * Fourteen states over the two places a lesson lives. A candidate is a row an administrator works on. A lesson is a
 * reviewed file that has passed its gate (sonar-learning/), and a release says whether that lesson may run now.
 * The same table is enforced in the database (docs/security/sql/21), so a route with a mistake in it cannot skip a
 * step. Nothing becomes active by counting: every step after `candidate` is a person's.
 *
 * Artifacts keep the names they were approved under. `fromArtifact` reads them in these words and rewrites no
 * history. Pure.
 */
export const LIFECYCLE_VERSION = 'lesson-lifecycle-v1';
export const LIFECYCLE = {
  observed: 'Observed',
  candidate: 'Candidate',
  draft: 'Draft',
  awaiting_evaluation: 'Awaiting evaluation',
  evaluation_incomplete: 'Evaluation incomplete',
  evaluation_failed: 'Evaluation failed',
  awaiting_approval: 'Awaiting approval',
  approved: 'Approved',
  staged: 'Staged',
  active: 'Active',
  suspended: 'Suspended',
  rejected: 'Rejected',
  superseded: 'Superseded',
  retired: 'Retired',
};
/** Where a candidate can go. It ends at `approved`: from there a file and its gate take over. */
export const CANDIDATE_MOVES = {
  observed: ['candidate', 'rejected'],
  candidate: ['draft', 'rejected'],
  draft: ['awaiting_evaluation', 'rejected'],
  awaiting_evaluation: [
    'evaluation_incomplete',
    'evaluation_failed',
    'awaiting_approval',
    'rejected',
  ],
  evaluation_incomplete: ['awaiting_evaluation', 'rejected'],
  evaluation_failed: ['draft', 'rejected'],
  awaiting_approval: ['approved', 'draft', 'rejected'],
  approved: ['superseded', 'retired'],
  rejected: [],
  superseded: [],
  retired: [],
};
/** Where a released lesson can go. A suspended one can come back, and a retired one cannot. */
export const RELEASE_MOVES = {
  staged: ['active', 'suspended', 'retired'],
  active: ['staged', 'suspended', 'superseded', 'retired'],
  suspended: ['staged', 'active', 'retired'],
  superseded: ['active', 'retired'],
  retired: [],
};
export const mayMove = (kind, from, to) =>
  Boolean((kind === 'release' ? RELEASE_MOVES : CANDIDATE_MOVES)[from]?.includes(to));
/** Only the review job makes this step. Every other one names the person who made it. */
export const BY_SYSTEM = [['observed', 'candidate']];

/* sonar-learning/ states (constants.js) in these words. */
const ARTIFACT = {
  captured: 'observed',
  extracted: 'draft',
  pending_validation: 'awaiting_evaluation',
  under_evaluation: 'awaiting_evaluation',
  approved: 'approved',
  staged: 'staged',
  active: 'active',
  superseded: 'superseded',
  rejected: 'rejected',
  rolled_back: 'suspended',
};
export const fromArtifact = (state) => ARTIFACT[state] || null;
