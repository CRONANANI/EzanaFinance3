/**
 * What the production embedder usually scores each capability description, and the lift a match
 * needs (Dec 28 2026). Written from /api/sonar/semantic-calibration?set=capabilities. `key` ties
 * it to the exact descriptions: change one and stage B records candidates and decides nothing
 * until this file is measured again.
 */
export const CALIBRATION = { key: null, usual: {}, accept: { accept: 99, margin: 99, also: 99 } };
