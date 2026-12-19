/**
 * The versioned dimension set the composite is measured against (pure).
 *
 * Before Dec 19, 2026 the composite denominator was "the dimensions that have
 * any data this year". When a dimension vanished for a year (2025: Wealth Gaps
 * and Education not yet reported) the bar dropped from 8 of 11 to 7 of 9, so
 * 9 countries qualified on fewer measured dimensions; against the fixed set
 * only 1 does. A country must never qualify because a dimension disappeared
 * globally, so eligibility is counted against this fixed, versioned list.
 *
 * Changing the list is a methodology change: bump DIMENSION_SET_VERSION and
 * METHODOLOGY_VERSION together, and say why in the changelog below.
 *
 * dimension-set-v1 (Dec 19, 2026): the 11 dimensions with a live, licensed
 * source (World Bank WDI). The 7 pending dimensions (internal conflict,
 * markets and financial center, reserve currency, geology, character and
 * social contracts, rule of law, acts of nature) are not in it: they have no
 * approved source, and adding WGI to any of them is a shadow proposal only.
 */

export const DIMENSION_SET_VERSION = 'dimension-set-v1';

export const DIMENSION_SET = Object.freeze([
  'economic_output',
  'expected_growth', // displayed as Real Economic Growth
  'debt_burden',
  'trade',
  'education',
  'innovation_technology',
  'infrastructure',
  'military_strength',
  'wealth_gaps',
  'cost_competition',
  'resource_efficiency',
]);

/** Share of the set a country needs for a composite rank (approved 70%). */
export const COMPOSITE_COVERAGE = 0.7;

/** 8 of 11 for dimension-set-v1. */
export const MIN_DIMENSIONS = Math.ceil(DIMENSION_SET.length * COMPOSITE_COVERAGE);

export function inDimensionSet(id) {
  return DIMENSION_SET.includes(id);
}
