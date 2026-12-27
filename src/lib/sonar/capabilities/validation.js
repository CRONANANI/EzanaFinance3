/**
 * What has been proven about each research capability, end to end (Dec 27 2026).
 *
 * A capability passes five tests in order: the question is recognised, the data exists, the
 * calculation runs, a written answer states it correctly, and the whole path has been run and
 * reviewed. The first three come from the code and its tests (contracts.js). The last two come
 * only from an approved evaluation run whose answers a person reviewed, recorded here:
 *
 *   '<evidence>': { written: 'passed' | 'failed', reviewed: { by, at, run } | null,
 *                   authenticated: { at } | null }
 *
 * Empty today: no paid evaluation has been approved, so no capability is marked as written or
 * validated end to end. An earlier model benchmark (Nov 2026) compared models on other
 * questions and is not counted.
 *
 * A capability recorded as 'failed' is withheld from suggested questions until it is corrected.
 * Client-safe and small: the question engine reads it.
 */
export const VALIDATION = {};

/** Suggested automatically: recognised, with data and any calculation it needs, and not failed. */
export const SUGGESTION_STANDARD = 'suggest-v1';

/**
 * Sources a question must not rest on yet: they ran in production and returned nothing every
 * time. The research still reads them; only the suggestion waits. product_segments returned no
 * record in 24 runs. Its reader was corrected on Dec 27 2026: remove it here after a production
 * run returns records. Kept equal to the level 0 capabilities behind questions by
 * scripts/check-sonar-methodologies.mjs.
 */
export const RETURNED_NOTHING = ['product_segments'];

export const isWithheld = (evidence, validation = VALIDATION) =>
  validation[evidence]?.written === 'failed' || RETURNED_NOTHING.includes(evidence);
