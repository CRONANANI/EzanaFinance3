/**
 * Which year the Empire rankings report (pure; covered by
 * scripts/check-empire-foundation.mjs and check-empire-phase2.mjs).
 *
 * The old rule, "the newest year with any score", picked 2025 in production:
 * 9 of 11 dimensions and 9 of 60 countries composite-eligible, so the United
 * States, Germany, Japan and 48 others had no composite rank. Newly published
 * World Bank years fill in over 12 to 24 months, so the newest year is almost
 * always the sparsest.
 *
 * Policy 'coverage-v2' (Dec 19, 2026; replaces coverage-v1):
 *   1. Consider the last 12 years that have scores.
 *   2. Eligibility is counted against the FIXED, versioned dimension set
 *      (src/lib/empire/dimension-set.js): >= 8 of 11. coverage-v1 used the
 *      dimensions with data that year, a denominator that shrank when a
 *      dimension was missing.
 *   3. Eligibility is counted in the SOVEREIGN ranking population, so adding
 *      territories, or registered entities the provider does not cover, can
 *      neither raise nor lower the bar.
 *   4. Choose the NEWEST year that has every set dimension live AND at least
 *      90% of the best sovereign-eligible count in the window.
 *   5. If no year qualifies, choose the year with the most eligible entities
 *      (newest on a tie).
 * Scores are never mixed across years: one observation year for every
 * dimension, because min-max normalization runs within a single year.
 *
 * candidates: [{ year, dims_live, countries_scored, eligible_all,
 *   eligible_sovereign, score_rows }] (the shape of empire_year_coverage());
 * the phase 1 shape { live_dims, eligible } is still accepted.
 */
import { DIMENSION_SET, COMPOSITE_COVERAGE, MIN_DIMENSIONS } from './dimension-set.js';

export const YEAR_POLICY = 'coverage-v2';
export const ELIGIBLE_SHARE = 0.9;
export { COMPOSITE_COVERAGE };

function normalize(c) {
  const eligibleSovereign = c.eligible_sovereign ?? c.eligibleSovereign;
  const eligibleAll = c.eligible_all ?? c.eligibleAll ?? c.eligible;
  return {
    year: Number(c.year),
    liveDims: Number(c.dims_live ?? c.live_dims ?? c.liveDims ?? 0),
    countriesScored: Number(c.countries_scored ?? c.countriesScored ?? 0),
    eligibleAll: Number(eligibleAll ?? 0),
    eligibleSovereign: Number(eligibleSovereign ?? eligibleAll ?? 0),
    scoreRows: Number(c.score_rows ?? c.scoreRows ?? 0),
  };
}

/**
 * @param {object[]} candidates
 * @param {{ setSize?: number }} [opts] the dimension-set size; defaults to the
 *   current set. A year qualifies only with every set dimension live.
 */
export function chooseSnapshotYear(candidates, opts = {}) {
  const list = (candidates || [])
    .filter((c) => Number.isInteger(Number(c?.year)))
    .map(normalize)
    .sort((a, b) => b.year - a.year)
    .slice(0, 12);
  if (!list.length) return null;

  const setSize = opts.setSize ?? DIMENSION_SET.length;
  const fullDims = Math.min(setSize, Math.max(...list.map((c) => c.liveDims)));
  const best = Math.max(...list.map((c) => c.eligibleSovereign));
  const floor = Math.ceil(best * ELIGIBLE_SHARE);
  const pick =
    best > 0 ? list.find((c) => c.liveDims >= fullDims && c.eligibleSovereign >= floor) : null;
  const chosen =
    pick ||
    [...list].sort((a, b) => b.eligibleSovereign - a.eligibleSovereign || b.year - a.year)[0];
  const newest = list[0];
  return {
    year: chosen.year,
    policy: YEAR_POLICY,
    reason: pick
      ? chosen.year === newest.year
        ? 'newest year has full coverage'
        : `newest year with all ${fullDims} set dimensions and at least ${Math.round(
            ELIGIBLE_SHARE * 100,
          )}% of the best sovereign-eligible count (${best})`
      : 'no year meets the coverage floor; chose the year with the most eligible entities',
    newestYear: newest.year,
    skipped: list.filter((c) => c.year > chosen.year).map((c) => c.year),
    minDimensions: MIN_DIMENSIONS,
    candidates: list,
  };
}

/**
 * Candidates from score rows ({ year, country_iso3, dimension_id }) when the
 * empire_year_coverage() RPC is not installed. `sovereign` is the set of codes
 * in the sovereign ranking (omit it and every code counts).
 */
export function candidatesFromRows(rows, { sovereign = null, dims = DIMENSION_SET } = {}) {
  const set = new Set(dims);
  const need = Math.ceil(set.size * COMPOSITE_COVERAGE);
  const dimsByYear = new Map();
  const perCountry = new Map();
  for (const r of rows || []) {
    if (!set.has(r.dimension_id)) continue;
    const y = Number(r.year);
    if (!dimsByYear.has(y)) dimsByYear.set(y, new Set());
    dimsByYear.get(y).add(r.dimension_id);
    const key = `${y}|${r.country_iso3}`;
    if (!perCountry.has(key)) perCountry.set(key, new Set());
    perCountry.get(key).add(r.dimension_id);
  }
  return [...dimsByYear.entries()]
    .map(([year, liveSet]) => {
      let scored = 0;
      let eligibleAll = 0;
      let eligibleSovereign = 0;
      let scoreRows = 0;
      for (const [key, s] of perCountry) {
        if (!key.startsWith(`${year}|`)) continue;
        const code = key.slice(key.indexOf('|') + 1);
        scored += 1;
        scoreRows += s.size;
        if (s.size >= need) {
          eligibleAll += 1;
          if (!sovereign || sovereign.has(code)) eligibleSovereign += 1;
        }
      }
      return {
        year,
        dims_live: liveSet.size,
        countries_scored: scored,
        eligible_all: eligibleAll,
        eligible_sovereign: eligibleSovereign,
        score_rows: scoreRows,
      };
    })
    .sort((a, b) => b.year - a.year);
}
