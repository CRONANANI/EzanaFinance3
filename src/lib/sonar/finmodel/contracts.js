/**
 * Sonar 6.6 financial modelling: shared contracts (pure, no I/O).
 *
 * Conventions used by every module in src/lib/sonar/finmodel (see
 * docs/SONAR_6_6_FINANCIAL_MODEL_CONTRACTS.md):
 *   - money is in units of the reporting currency (dollars, not millions);
 *   - rates, growth, margins and shares of revenue are decimal fractions (0.12 = 12%);
 *   - share counts are absolute shares; multiples are plain ratios (12.5 = 12.5x);
 *   - dates are ISO yyyy-mm-dd; currencies are ISO 4217 codes;
 *   - nothing is rounded inside a calculation; rounding happens only in display code.
 *
 * Every number a model emits has an origin (LINEAGE): a reported fact, a derived metric, a
 * model assumption, a scenario assumption or a model output. A result carries a STATUS; a
 * partial model returns its valid intermediate results and withholds the rest with a reason.
 */

export const ENGINE_VERSION = 'finmodel-6.6.0';

export const LINEAGE = {
  REPORTED: 'reported_fact',
  DERIVED: 'derived_metric',
  ASSUMPTION: 'model_assumption',
  SCENARIO: 'scenario_assumption',
  OUTPUT: 'model_output',
  MARKET: 'market_observation',
};

/** Where an assumption came from (section 24 of the 6.6 brief). */
export const ASSUMPTION_SOURCE = {
  OBSERVED: 'source_observed',
  USER: 'user_provided',
  DEFAULT: 'documented_default',
  DERIVED: 'derived_method',
  ILLUSTRATIVE: 'illustrative_scenario',
};

export const STATUS = {
  COMPLETE: 'complete',
  COMPLETE_LIMITED: 'complete_with_limitations',
  PARTIAL: 'partial',
  MISSING_INPUT: 'missing_critical_input',
  UNSUPPORTED: 'unsupported_business_type',
  INVALID_ASSUMPTIONS: 'invalid_assumptions',
  PROVIDER_UNAVAILABLE: 'provider_unavailable',
  FAILED: 'calculation_failed',
  PRICE_UNVERIFIED: 'price_basis_unverified',
};

export const STATUS_LABEL = {
  complete: 'Complete',
  complete_with_limitations: 'Complete with disclosed limitations',
  partial: 'Partial',
  missing_critical_input: 'Missing critical input',
  unsupported_business_type: 'Unsupported for this business type',
  invalid_assumptions: 'Invalid assumptions',
  provider_unavailable: 'Provider unavailable',
  calculation_failed: 'Calculation failed',
  price_basis_unverified: 'Price basis unverified',
};

/** Data-quality reasons (section 31). */
export const ISSUE = {
  SOURCE_UNAVAILABLE: 'source_unavailable',
  MISSING_PERIOD: 'missing_historical_period',
  PARTIAL_REPORTING: 'partial_reporting',
  CONCEPT_UNSUPPORTED: 'concept_unsupported',
  INVALID_CALCULATION: 'invalid_calculation',
  INVALID_ASSUMPTION: 'invalid_assumption',
  INCOMPATIBLE_TYPE: 'incompatible_company_type',
  STALE_PRICE: 'stale_market_price',
  PRICE_UNVERIFIED: 'unverified_price_basis',
  ENTITY_CONFLICT: 'entity_conflict',
  SUCCESSION_INCOMPLETE: 'incomplete_historical_succession',
  PARTIAL_PEERS: 'partial_peer_coverage',
  CURRENCY_MISMATCH: 'currency_mismatch',
  SHARE_BASIS: 'incompatible_share_basis',
  TERMINAL_DOMINANT: 'terminal_value_dominant',
  NEGATIVE_FCFF: 'negative_or_unstable_fcff',
  INCOMPLETE_CAPITAL_STRUCTURE: 'incomplete_capital_structure',
  DATE_MISMATCH: 'incompatible_observation_dates',
};

export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** An assumption value with its provenance: raw numbers are read as documented defaults. */
export function assumption(value, source = ASSUMPTION_SOURCE.DEFAULT, note = null) {
  return { value, source, note };
}

/** Read an assumption that may be a raw value or { value, source, note }. */
export function valueOf(a) {
  if (a && typeof a === 'object' && !Array.isArray(a) && 'value' in a) return a.value;
  return a;
}
export function sourceOf(a, fallback = ASSUMPTION_SOURCE.DEFAULT) {
  if (a && typeof a === 'object' && !Array.isArray(a) && 'source' in a) return a.source;
  return fallback;
}

/** A fact as the canonical input layer produces it (see periods.js). */
export function fact(value, meta = {}) {
  return {
    value: isNum(value) ? value : null,
    unit: meta.unit || 'currency',
    currency: meta.currency || null,
    concept: meta.concept || null,
    sourceConcept: meta.sourceConcept || null,
    periodStart: meta.periodStart || null,
    periodEnd: meta.periodEnd || null,
    fiscalYear: meta.fiscalYear ?? null,
    fiscalQuarter: meta.fiscalQuarter ?? null,
    filed: meta.filed || null,
    accession: meta.accession || null,
    cik: meta.cik || null,
    ticker: meta.ticker || null,
    statement: meta.statement || null,
    kind: meta.kind || LINEAGE.REPORTED,
    source: meta.source || null,
    quality: meta.quality || (isNum(value) ? 'ok' : 'missing'),
  };
}

/**
 * Walk any result and report every non-finite number (NaN, Infinity). The invariant is
 * that none reach the output: an invalid value is null with a reason, never NaN or 0.
 */
export function findNonFinite(obj, path = '$', out = []) {
  if (typeof obj === 'number') {
    if (!Number.isFinite(obj)) out.push(path);
  } else if (Array.isArray(obj)) {
    obj.forEach((v, i) => findNonFinite(v, `${path}[${i}]`, out));
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) findNonFinite(v, `${path}.${k}`, out);
  }
  return out;
}

/** Worst status first: the overall status of a bundle of model parts. */
const RANK = [
  STATUS.FAILED,
  STATUS.UNSUPPORTED,
  STATUS.INVALID_ASSUMPTIONS,
  STATUS.MISSING_INPUT,
  STATUS.PROVIDER_UNAVAILABLE,
  STATUS.PARTIAL,
  STATUS.PRICE_UNVERIFIED,
  STATUS.COMPLETE_LIMITED,
  STATUS.COMPLETE,
];
export function worstStatus(list) {
  const present = (list || []).filter(Boolean);
  for (const s of RANK) if (present.includes(s)) return s;
  return STATUS.COMPLETE;
}
