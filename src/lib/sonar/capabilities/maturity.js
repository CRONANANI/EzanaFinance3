/**
 * How far each capability has been proven (Phase IV, Dec 27 2026).
 *
 *   0 declared             in a registry; nothing shows it returns anything
 *   1 data available       its records exist and can be read
 *   2 calculation          its figures match values worked out independently of Sonar's code
 *   3 research pipeline    planned, read, calculated and assembled in real production runs
 *   4 written answer       a model has explained it correctly across representative cases
 *   5 end to end           authenticated runs, live evaluation and a person's review
 *
 * Levels are read from dated evidence (below, and validation.js for 4 and 5), never from a unit
 * test passing. They say what is PROVEN. They do not switch anything on or off: a capability at
 * level 1 stays available and a plan does not change a level. A suggested question is held back
 * only when its written evaluation failed, or its source returned nothing in every production
 * run (validation.js). `evaluationPriority` orders the evaluation work.
 *
 * Pure and small. Not imported by browser code.
 */
import { VALIDATION } from './validation.js';

export const MATURITY_VERSION = 'maturity-v1';
export const MATURITY = [
  { level: 0, id: 'declared', label: 'Declared' },
  { level: 1, id: 'data', label: 'Data available' },
  { level: 2, id: 'calculation', label: 'Calculation validated' },
  { level: 3, id: 'pipeline', label: 'Research pipeline validated' },
  { level: 4, id: 'written', label: 'Written answer validated' },
  { level: 5, id: 'end_to_end', label: 'End-to-end validated' },
];

/* Every source that ran in the 93 stored production runs, Nov 5 to Dec 27 2026, from
   sonar_research_events: [runs, without error, with at least one record, last run]. Counts only.
   Refresh with the query in docs/sonar/SONAR_BASELINE_2026-12-27.md. */
export const PRODUCTION_READ_AT = '2026-12-27';
export const PRODUCTION = {
  news: [89, 89, 60, '2026-12-27'],
  echo: [74, 74, 55, '2026-12-27'],
  revenue_geo: [41, 41, 38, '2026-12-02'],
  price_performance: [35, 35, 33, '2026-12-02'],
  sec_filings: [34, 34, 31, '2026-12-02'],
  macro_series: [26, 26, 26, '2026-12-27'],
  company_financials: [24, 24, 23, '2026-11-30'],
  analysts: [24, 24, 24, '2026-11-30'],
  market_snapshot: [24, 24, 24, '2026-11-30'],
  product_segments: [24, 24, 0, '2026-11-30'],
  peer_financials: [23, 23, 22, '2026-11-30'],
  institutional_13f: [23, 22, 22, '2026-12-02'],
  capex_monetization: [22, 22, 21, '2026-11-30'],
  lobbying_company: [22, 3, 0, '2026-12-02'],
  industry_registry: [21, 21, 21, '2026-12-02'],
  contracts_history: [20, 20, 18, '2026-12-02'],
  competitive_products: [19, 19, 4, '2026-11-30'],
  prediction_markets: [18, 15, 15, '2026-12-27'],
  politician_dossier: [17, 17, 17, '2026-11-28'],
  value_chain: [14, 14, 7, '2026-11-30'],
  congress_company: [10, 10, 10, '2026-11-30'],
  sanctions: [9, 9, 9, '2026-11-28'],
  macro_country: [8, 8, 8, '2026-12-27'],
  commodity_series: [8, 8, 8, '2026-11-11'],
  estimates: [7, 7, 7, '2026-11-28'],
  lobbying_associations: [6, 6, 0, '2026-11-24'],
  export_controls: [5, 5, 4, '2026-11-07'],
  disclosures: [5, 5, 1, '2026-11-08'],
  fund_mandate: [5, 5, 0, '2026-11-28'],
  lobbying_profile: [5, 5, 1, '2026-11-24'],
  lobbying_leaders: [5, 1, 1, '2026-12-27'],
  holder_positioning: [5, 5, 5, '2026-11-05'],
  congress_sector: [5, 5, 5, '2026-11-30'],
  hyperscaler_capex: [4, 4, 1, '2026-11-08'],
  contracts_profile: [4, 4, 2, '2026-11-30'],
  congress_activity: [2, 2, 2, '2026-11-07'],
};
/* Never in a stored run, but their tables were read and hold current records. */
const TABLES = {
  federal_rules: 'federal rules table',
  public_attention: 'Wikipedia article views, 26 topics',
  campaign_finance: '538 sitting members',
  /* Added Dec 31 2026 (live-datasets.js). The page of each reads the same records daily; no
     production research run has used them yet. */
  shipping_activity: 'daily ship transits and port calls',
  armed_conflict: 'conflict events since January 2024',
  crowd_forecasts: 'open play-money forecasts',
  fund_holdings: 'fund holdings reports',
  executive_pay: 'pay-versus-performance tables',
  activist_stakes: 'Schedule 13D and 13G records',
  insider_trades: 'Form 4 transactions',
  country_rankings: 'published country scores',
  property_market: 'seven US property series',
  consumer_spending: 'Census retail sales since 1992',
  legislation: 'recently updated bills and committee meetings',
  /* Read through a filing summary since Dec 27 2026; checked against production by query. */
  lobbying_company: 'lobbying filing summary',
  lobbying_leaders: 'lobbying filing summary',
  /* Added Dec 28 2026. Their tables hold current records; no production run has used them yet. */
  leadership_records: 'insider filings, company news and prediction markets',
  balance_sheet: 'balance sheet facts from SEC filings',
  contractor_exposure: 'federal obligations by company and fiscal year',
};
/* The way it is read was replaced after the runs above, so they prove nothing about it now. */
const READ_CHANGED = new Set(['lobbying_company', 'lobbying_leaders', 'product_segments']);

/* Calculations whose results equal values worked out outside Sonar (numpy and scipy, on the same inputs), and the script that compares them. */
const NUMBERS = 'scripts/check-sonar-portfolio-numbers.mjs';
export const INDEPENDENT = {
  'portfolio:benchmark': NUMBERS,
  'portfolio:correlation': NUMBERS,
  'portfolio:risk_contribution': NUMBERS,
  'portfolio:drawdown': NUMBERS,
  'portfolio:stress_test': NUMBERS,
  'portfolio:rebalancing': NUMBERS,
  'portfolio:addition': NUMBERS,
  'portfolio:etf_overlap': NUMBERS,
  'portfolio:macro': NUMBERS,
  'portfolio:optimization': NUMBERS,
  'portfolio:income': NUMBERS,
  'portfolio:liquidity': NUMBERS,
};

const MIN_RUNS = 5;

/**
 * @param {{ id, kind }} c  a contract, or anything with its id and kind
 * @returns {{ level, id, label, evidence: string[], next: string }}
 */
export function maturityOf({ id, kind }, { validation = VALIDATION } = {}) {
  const v = validation[id] || {};
  const evidence = [];
  let level = 0;
  const p = kind === 'source' ? PRODUCTION[id] : null;
  const calculates = kind !== 'source';
  const read = p ? p[2] > 0 : false;
  const changed = READ_CHANGED.has(id);
  if ((read && !changed) || TABLES[id]) {
    level = 1;
    evidence.push(
      read && !changed
        ? `${p[2]} of ${p[0]} production runs returned records, last on ${p[3]}`
        : `${TABLES[id]}, read ${PRODUCTION_READ_AT}`,
    );
  } else if (p)
    evidence.push(
      changed
        ? `${p[2]} of ${p[0]} production runs returned records; the read was replaced on ${PRODUCTION_READ_AT} and has not run since`
        : `${p[2]} of ${p[0]} production runs returned records`,
    );
  else if (!calculates) evidence.push('not in any stored production run');
  /* Portfolio, composer and council analyses read tables and prices the app shows every day. */
  if (calculates) {
    level = 1;
    evidence.push('its records are the ones the app already shows');
  }
  if (INDEPENDENT[id]) {
    level = 2;
    evidence.push(`figures equal independent ones (${INDEPENDENT[id]})`);
  }
  /* A source that cites records has no calculation to validate, so runs are its next proof. */
  if (level >= 1 && p && !changed && p[2] >= MIN_RUNS && p[1] / p[0] >= 0.8 && p[2] / p[0] >= 0.5) {
    level = 3;
    evidence.push('in finished production runs, planned and assembled as evidence');
  }
  if (v.written === 'passed') {
    level = Math.max(level, 4);
    evidence.push('written answers passed a live evaluation');
    if (v.reviewed?.by && v.reviewed?.at && v.authenticated?.at) {
      level = 5;
      evidence.push(`reviewed by a person on ${v.reviewed.at}`);
    }
  }
  const m = MATURITY[level];
  return {
    ...m,
    evidence,
    next: nextFor(level, { calculates, changed, failed: v.written === 'failed' }),
  };
}

function nextFor(level, { calculates, changed, failed }) {
  if (failed) return 'correct what the written evaluation found, then run it again';
  if (level === 0)
    return changed ? 'a production run with the new read' : 'a run that returns records';
  if (level === 1 && calculates) return 'an independent check of its figures';
  if (level <= 2) return `${MIN_RUNS} production runs that return records`;
  if (level === 3) return 'the live written evaluation';
  if (level === 4) return 'an authenticated run and a person’s review';
  return 'nothing';
}

/** Lowest-proven capabilities that questions rest on most, first: what to evaluate next. */
export const evaluationPriority = (contracts, uses = new Map(), opts) =>
  contracts
    .map((c) => ({ id: c.id, questions: uses.get(c.id)?.size || 0, maturity: maturityOf(c, opts) }))
    .filter((x) => x.maturity.level < 5)
    .sort((a, b) => b.questions - a.questions || a.maturity.level - b.maturity.level);
