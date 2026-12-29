/**
 * What a federal award says about a company, and what it does not (Phase VIII, Dec 29 2026).
 *
 * Six figures are easily taken for one another. Only two of them are about what a company sold:
 *
 *   commitment    money an agency has obligated under contracts. Public record, not revenue
 *   ceiling       the most an award may reach with every option used. Not committed
 *   recognized    revenue from the government that the company itself reports
 *   customer      a customer's share of revenue that the company itself reports
 *   potential     commitments that are large beside the company's size. A reason to look
 *   confirmed     the company's own filing names the government as a customer it depends on
 *
 * Commitments over revenue is a relative procurement scale. It compares the size of two things from two sources and
 * two calendars, and is never a share of revenue. Pure.
 */
export const PROCUREMENT_VERSION = 'procurement-v1';
export const PROCUREMENT = {
  commitment: 'Federal contract commitments',
  ceiling: 'Award ceilings',
  recognized: 'Reported government revenue',
  customer: 'Reported customer share',
  potential: 'Potential procurement exposure',
  confirmed: 'Dependence stated by the company',
};
export const SCALE_LABEL = 'Commitments against revenue';
/**
 * From here a company is worth reading for procurement. It is this product's own screening rule: it keeps lists
 * short, and shows nothing about whether a company depends on the work.
 */
export const SCREEN_FROM = 0.05;

const ok = (x) => typeof x === 'number' && Number.isFinite(x);
/**
 * @param {{ commitments?: number, revenue?: number, reportedShare?: number, statement?: string }} x
 *   reportedShare  the government's share of revenue in the company's own filing
 *   statement      its own sentence naming the government as a customer
 * @returns {{ standing: 'confirmed'|'potential'|'small'|'unknown', scale: number|null, reportedShare: number|null }}
 */
export function procurementStanding({
  commitments = null,
  revenue = null,
  reportedShare = null,
  statement = null,
} = {}) {
  const scale = ok(commitments) && ok(revenue) && revenue > 0 ? commitments / revenue : null;
  const share = ok(reportedShare) ? reportedShare : null;
  return {
    version: PROCUREMENT_VERSION,
    standing:
      share != null || statement
        ? 'confirmed'
        : scale == null
          ? 'unknown'
          : scale >= SCREEN_FROM
            ? 'potential'
            : 'small',
    scale,
    reportedShare: share,
  };
}
