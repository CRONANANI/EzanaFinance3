/**
 * plainMethod (Nov 29 2026 response-experience repair). Pure and client-safe.
 */

/* XBRL concept names as a reader says them (Nov 29 2026 repair). The main answer shows the
   plain description; the exact concept lineage stays in the detailed methodology. */
const CONCEPT_WORDS = [
  ['LongTermDebtAndCapitalLeaseObligations', 'long-term debt including finance leases'],
  ['LongTermDebtNoncurrent', 'long-term debt (non-current)'],
  ['LongTermDebtCurrent', 'current portion of long-term debt'],
  ['LongTermDebt', 'total long-term debt'],
  ['DebtCurrent', 'current debt'],
  ['CommercialPaper', 'commercial paper'],
  ['ShortTermBorrowings', 'short-term borrowings'],
  ['PaymentsToAcquirePropertyPlantAndEquipment', 'capital expenditure'],
  ['NetCashProvidedByUsedInOperatingActivities', 'operating cash flow'],
  ['RevenueFromContractWithCustomerExcludingAssessedTax', 'revenue'],
  ['CashAndCashEquivalentsAtCarryingValue', 'cash and equivalents'],
  ['WeightedAverageNumberOfDilutedSharesOutstanding', 'diluted shares'],
];

/**
 * A method or derivation string with XBRL concept names replaced by plain words, and " + "
 * between components read as "plus". Anything unrecognized is left as written.
 */
export function plainMethod(text) {
  let out = String(text ?? '');
  for (const [concept, words] of CONCEPT_WORDS)
    out = out.replace(new RegExp(`(?:us-gaap:)?\\b${concept}\\b`, 'g'), words);
  return out.replace(/\s\+\s/g, ' plus ').replace(/\s+minus\s+/g, ' minus ');
}
