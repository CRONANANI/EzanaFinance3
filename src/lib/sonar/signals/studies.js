/**
 * Research studies Sonar can describe or run, each with everything it would need (Phase VII, Dec 29 2026).
 *
 * Five classes, and a study never moves up on its own:
 *
 *   descriptive    what the records show, for what was asked. Runs in answers
 *   exploratory    an association over past data. It may be coincidence
 *   hypothesis     one test written down before the data was looked at
 *   out_of_sample  the same rule on days it has not seen
 *   reviewed       checked by a person who did not write it. None is
 *
 * `runs` says whether code does it today. `needs` names readiness contracts, and whether the past has to be
 * rebuilt as it was known. studyReady() compares that with the data, so a study is held back for what is
 * missing and never run to have a result. Pure.
 */
import { DATASET } from '../readiness/contracts.js';

export const STUDIES_VERSION = 'studies-v1';
export const STUDY_CLASS = {
  descriptive: 'Describes the records',
  exploratory: 'Exploratory association',
  hypothesis: 'Test of one hypothesis',
  out_of_sample: 'Tested on unseen data',
  reviewed: 'Independently reviewed',
};
const S = (id, x) => ({
  id,
  class: 'exploratory',
  runs: false,
  frequency: null,
  benchmark: null,
  costs: null,
  outOfSample: null,
  confounders: [],
  limits: [],
  signal: null,
  ...x,
});

export const STUDIES = [
  S('congress_disclosures_one_company', {
    class: 'descriptive',
    runs: true,
    hypothesis: 'None. It describes returns after disclosures in one company.',
    mechanism: 'A disclosure is public information that others may act on.',
    needs: [
      { dataset: 'congress', asKnown: true },
      { dataset: 'prices', asKnown: false },
    ],
    universe: 'The company asked about',
    period: 'Two years',
    outcome: 'Return over 5 and 21 sessions',
    benchmark: 'Broad market fund',
    lag: 'First session after disclosure',
    sample: 'Every disclosure with a date. One event a day',
    method: 'Average less the market, with errors for overlapping days from 30 events',
    coverage: '30 separate days for a test',
    confounders: ['Market moves', 'Company results on the same days'],
    limits: ['Chosen because it was asked about.'],
  }),
  S('congress_disclosures_all', {
    signal: 'congress_buys',
    hypothesis: 'Shares bought by members beat the market after disclosure.',
    mechanism: 'Members may read public policy better than investors do.',
    needs: [
      { dataset: 'congress', asKnown: true },
      { dataset: 'prices', asKnown: true },
    ],
    universe: 'Every ticker disclosed, those that stopped trading included',
    period: '2014 to now',
    outcome: 'Return over 5, 21 and 63 sessions',
    benchmark: 'Broad market fund',
    costs: '20 basis points each way',
    lag: 'First session after disclosure',
    sample: 'Purchases by any member',
    method: 'Event study, errors for overlap, every horizon counted',
    outOfSample: 'Walk-forward in four folds',
    coverage: 'Prices for every name, stopped ones too',
    confounders: ['Sector and size', 'Members trading together'],
    limits: ['Names that stopped trading have no prices here, so it cannot run.'],
  }),
  S('commitments_and_growth', {
    class: 'descriptive',
    runs: true,
    hypothesis: 'None. It sets federal commitments beside later company growth.',
    mechanism: 'Committed money becomes revenue as work is done.',
    needs: [
      { dataset: 'contracts', asKnown: false },
      { dataset: 'fundamentals', asKnown: false },
    ],
    universe: 'The company asked about',
    period: 'Complete federal years on file',
    outcome: 'Revenue growth in the company year ending 2 to 14 months after',
    lag: 'One federal year',
    sample: 'Every complete year',
    method: 'Years that moved the same way',
    coverage: 'Five years before anything is said',
    confounders: ['Commercial sales', 'Acquisitions', 'Awards over many years'],
    limits: ['Total revenue, not government revenue.'],
  }),
  S('awards_and_returns', {
    signal: 'contract_awards',
    hypothesis: 'Shares rise after large awards become public.',
    mechanism: 'An award adds to expected revenue.',
    needs: [
      { dataset: 'contracts', asKnown: true },
      { dataset: 'prices', asKnown: true },
    ],
    universe: 'Listed contractors',
    period: 'From the first award with a publication date',
    outcome: 'Return over 5 and 21 sessions',
    benchmark: 'Broad market fund',
    costs: '20 basis points each way',
    lag: 'First session after publication',
    sample: 'Awards above 1% of yearly revenue',
    method: 'Event study',
    outOfSample: 'Walk-forward in four folds',
    coverage: 'Publication dates for every award',
    confounders: ['Awards expected before', 'Defense awards published 90 days late'],
    limits: ['Publication dates are not stored for older awards, so it cannot run.'],
  }),
  S('attention_and_sales', {
    class: 'descriptive',
    runs: true,
    hypothesis: 'None. It sets page views beside reported sales.',
    mechanism: 'Interest can come before a purchase.',
    needs: [
      { dataset: 'search_interest', asKnown: false },
      { dataset: 'fundamentals', asKnown: false },
    ],
    universe: 'Companies with a reviewed article',
    period: 'Quarters with both figures',
    frequency: 'Quarterly',
    outcome: 'Sales growth on a year before',
    lag: 'None: the same quarter',
    sample: 'Quarters with at least 86 of 91 days',
    method: 'Correlation of yearly growth, with its range',
    coverage: 'Eight quarters',
    confounders: ['News', 'Prices', 'Other brands'],
    limits: ['The articles were chosen from companies known today.'],
  }),
  S('ownership_and_results', {
    signal: 'fund_changes',
    hypothesis: 'Managers add before results improve.',
    mechanism: 'Managers research companies and act on it.',
    needs: [
      { dataset: '13f', asKnown: true },
      { dataset: 'fundamentals', asKnown: true },
    ],
    universe: 'Companies held by managers in both quarters',
    period: 'Eight quarters or more',
    frequency: 'Quarterly',
    outcome: 'Revenue growth in the next reported quarter',
    lag: 'From the filing date',
    sample: 'The same managers in consecutive quarters',
    method: 'Rank correlation across companies, one quarter at a time',
    outOfSample: 'Last two quarters kept aside',
    coverage: 'Complete quarters only',
    confounders: ['Index funds', 'Size', 'Sector'],
    limits: ['Too few complete quarters, and first reported results are only now being stored.'],
  }),
  S('macro_sensitivity', {
    class: 'descriptive',
    runs: true,
    hypothesis: 'None. It measures how a share has moved with rates, the dollar and oil.',
    mechanism: 'Funding cost, translation of sales and input cost.',
    needs: [
      { dataset: 'prices', asKnown: false },
      { dataset: 'macro', asKnown: false },
    ],
    universe: 'The company asked about',
    period: 'Six months to five years',
    frequency: 'Daily',
    outcome: 'Daily return beside the market',
    lag: 'Same day',
    sample: 'Days with all series',
    method:
      'Regression with Newey-West errors. Change between stretches that share no day is tested',
    coverage: '120 days',
    confounders: ['The series move together'],
    limits: ['Same-day movement predicts nothing.'],
  }),
];
export const STUDY = Object.fromEntries(STUDIES.map((s) => [s.id, s]));

const HELD = new Set([
  'not_licensed',
  'not_collected',
  'provider_unavailable',
  'partially_ingested',
]);
/**
 * Whether the data allows a study now.
 * @param {Array<{ id, state, says }>} readiness  readiness/state.js readinessFor()
 */
export function studyReady(study, readiness = []) {
  const by = new Map(readiness.map((r) => [r.id, r]));
  const blockers = [];
  for (const n of study.needs) {
    const c = DATASET[n.dataset];
    const r = by.get(n.dataset);
    if (n.asKnown && c?.pointInTime?.ready !== 'yes')
      blockers.push(
        `${c?.label}: a past day cannot be rebuilt as it was known (${(c?.pointInTime?.lacks || []).join('; ') || 'not stored'}).`,
      );
    if (r && HELD.has(r.state)) blockers.push(`${r.label}: ${r.says.toLowerCase()}.`);
  }
  return { ready: study.runs && !blockers.length, runs: study.runs, blockers };
}
