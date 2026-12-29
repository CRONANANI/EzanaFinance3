/**
 * Signals that could be studied, and what stands in the way (Phase VI, Dec 28 2026).
 *
 * All of them are `exploratory`. A change of status is a reviewed change to this file, with the study's
 * result and the reviewer in it. No code path sets it, and Sonar's answers may say only that no signal has
 * been validated.
 */
export const SIGNAL_STATUS = ['exploratory', 'under_review', 'validated', 'rejected'];

const S = (id, label, source, publicAt, blockers) => ({
  id,
  label,
  source,
  publicAt,
  status: 'exploratory',
  blockers,
});

export const SIGNALS = [
  S(
    'congress_buys',
    'Purchases disclosed by members of Congress',
    'congressional_trades',
    'filing date, up to 45 days after the trade',
    ['Amounts are ranges.', 'Names that stopped trading are not kept.'],
  ),
  S(
    'insider_buys',
    'Open-market purchases by company insiders',
    'insider_transactions',
    'acceptance time of the filing',
    ['Names that stopped trading are not kept.'],
  ),
  S(
    'fund_changes',
    'Changes in large managers’ quarterly holdings',
    'institutional_ownership',
    'filing date, up to 45 days after the quarter',
    ['Two quarters of history are loading. Eight or more are needed.'],
  ),
  S(
    'contract_awards',
    'Large federal contract awards',
    'government_contracts',
    'publication date of the award record',
    [
      'The publication date is not stored for older awards, and the award date would let a study see the future.',
    ],
  ),
  S(
    'estimate_revisions',
    'Changes in analysts’ estimates',
    'earnings_estimates',
    'the day the estimate was read',
    ['Only the latest estimates are kept, so past revisions cannot be rebuilt.'],
  ),
];

export const validatedSignals = () => SIGNALS.filter((s) => s.status === 'validated');

/** What an answer may say when it is asked for a prediction. */
export const NO_SIGNAL =
  'Ezana has no signal that has been shown to predict returns. The figures here show what follows from stated assumptions.';
