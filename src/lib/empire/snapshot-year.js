/**
 * Which year the Empire rankings report (pure; covered by
 * scripts/check-empire-foundation.mjs).
 *
 * The old rule, "the newest year with any score", picked 2025 in production:
 * 9 of 11 dimensions and 9 of 60 countries composite-eligible, so the United
 * States, Germany, Japan and 48 others had no composite rank. Newly published
 * World Bank years fill in over 12 to 24 months, so the newest year is almost
 * always the sparsest.
 *
 * Policy (version 'coverage-v1'):
 *   1. Consider the last 12 years that have scores.
 *   2. The full dimension set is the most dimensions any of those years has.
 *   3. Choose the NEWEST year that has the full dimension set AND at least
 *      90% of the best composite-eligible count in the window.
 *   4. If no year qualifies, choose the year with the most eligible entities
 *      (newest on a tie).
 * Scores are never mixed across years: one snapshot year for every
 * dimension, because min-max normalization runs within a single year.
 *
 * candidates: [{ year, live_dims, countries_scored, eligible, score_rows }]
 * (the shape of the empire_snapshot_candidates() RPC; candidatesFromRows()
 * builds the same from score rows when the RPC is not installed yet).
 */

export const YEAR_POLICY = 'coverage-v1';
export const ELIGIBLE_SHARE = 0.9;
export const COMPOSITE_COVERAGE = 0.7;

export function chooseSnapshotYear(candidates) {
  const list = (candidates || [])
    .filter((c) => Number.isInteger(Number(c?.year)))
    .map((c) => ({
      year: Number(c.year),
      liveDims: Number(c.live_dims ?? c.liveDims ?? 0),
      countriesScored: Number(c.countries_scored ?? c.countriesScored ?? 0),
      eligible: Number(c.eligible ?? 0),
      scoreRows: Number(c.score_rows ?? c.scoreRows ?? 0),
    }))
    .sort((a, b) => b.year - a.year)
    .slice(0, 12);
  if (!list.length) return null;

  const maxDims = Math.max(...list.map((c) => c.liveDims));
  const maxEligible = Math.max(...list.map((c) => c.eligible));
  const floor = Math.ceil(maxEligible * ELIGIBLE_SHARE);
  const pick = list.find((c) => c.liveDims === maxDims && c.eligible >= floor);
  const chosen = pick || [...list].sort((a, b) => b.eligible - a.eligible || b.year - a.year)[0];
  const newest = list[0];
  return {
    year: chosen.year,
    policy: YEAR_POLICY,
    reason: pick
      ? chosen.year === newest.year
        ? 'newest year has full coverage'
        : `newest year with all ${maxDims} dimensions and at least ${Math.round(ELIGIBLE_SHARE * 100)}% of the best eligible count`
      : 'no year meets the coverage floor; chose the year with the most eligible entities',
    newestYear: newest.year,
    skipped: list.filter((c) => c.year > chosen.year).map((c) => c.year),
    candidates: list,
  };
}

/** Candidate rows from raw score rows ({ year, country_iso3, dimension_id }). */
export function candidatesFromRows(rows) {
  const dimsByYear = new Map();
  const perCountry = new Map();
  for (const r of rows || []) {
    const y = Number(r.year);
    if (!dimsByYear.has(y)) dimsByYear.set(y, new Set());
    dimsByYear.get(y).add(r.dimension_id);
    const key = `${y}|${r.country_iso3}`;
    if (!perCountry.has(key)) perCountry.set(key, new Set());
    perCountry.get(key).add(r.dimension_id);
  }
  return [...dimsByYear.entries()]
    .map(([year, dims]) => {
      const need = Math.ceil(dims.size * COMPOSITE_COVERAGE);
      let scored = 0;
      let eligible = 0;
      let scoreRows = 0;
      for (const [key, set] of perCountry) {
        if (!key.startsWith(`${year}|`)) continue;
        scored += 1;
        scoreRows += set.size;
        if (set.size >= need) eligible += 1;
      }
      return {
        year,
        live_dims: dims.size,
        countries_scored: scored,
        eligible,
        score_rows: scoreRows,
      };
    })
    .sort((a, b) => b.year - a.year);
}
