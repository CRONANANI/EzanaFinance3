/**
 * Screen detail (P1, Nov 30 2026): the structured record a screening dashboard renders.
 *
 * runScreen (analytics-server.js) computes the values; this module only arranges them:
 * every company that passed every condition (matches), every company that passed all but
 * one condition and failed that one outright (near misses, "passed the margin bar, 13F
 * managers fell"), the per-company figures each chart and table column needs, the funnel,
 * the comparable-filer count, the reporting periods and the data-quality checks. A value the
 * screen did not compute is null here and is never filled in.
 *
 * Pure, deterministic, no imports beyond the measure table.
 */
import { SCREEN_MEASURES } from './screen.js';

export const SCREEN_DETAIL_VERSION = 'screen-detail-v1';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One company's figures, as the dashboard reads them. */
function companyRow(ticker, v = {}, extra = {}) {
  return {
    ticker,
    name: v.name || null,
    operating_margin: num(v.operating_margin),
    operating_margin_prior: num(v.operating_margin_prior),
    margin_change: num(v.margin_change),
    revenue: num(v.revenue),
    fiscalYearEnd: v.fiscalYearEnd || null,
    holders_now: num(v.holders13f_now),
    holders_prior: num(v.holders13f_prior),
    holders_change: num(v.holders13f_change),
    opened: num(v.holders13f_opened),
    closed: num(v.holders13f_closed),
    values: Object.fromEntries(Object.values(SCREEN_MEASURES).map((m) => [m.key, num(v[m.key])])),
    ...extra,
  };
}

/**
 * @param matrix      screenEntities matrix rows ({ ticker, cells: { [conditionId]: verdict } })
 * @param conditions  the screen's conditions ({ id, metric, label, op, value })
 * @param values      runScreen's per-ticker values
 * @param matchOrder  the final ranked tickers (the screen's own order)
 */
export function buildScreenDetail({
  matrix = [],
  conditions = [],
  values = {},
  matchOrder = [],
  funnel = [],
  universeLabel = '',
  period13f = null,
  prior13f = null,
  comparable13f = null,
  marginAboveRevenue = [],
  noFilings = [],
  coverage = null,
  dataQuality = null,
} = {}) {
  const ids = conditions.map((c) => c.id);
  const matches = matchOrder.map((t, i) => companyRow(t, values[t], { rank: i + 1, match: true }));
  const matchSet = new Set(matchOrder);
  const nearMisses =
    ids.length >= 2
      ? matrix
          .filter((m) => !matchSet.has(m.ticker))
          .map((m) => {
            const failed = ids.filter((id) => m.cells?.[id] === 'fail');
            const passed = ids.filter((id) => m.cells?.[id] === 'pass');
            return failed.length === 1 && passed.length === ids.length - 1
              ? { ticker: m.ticker, failedOn: failed[0] }
              : null;
          })
          .filter(Boolean)
          .map((m) =>
            companyRow(m.ticker, values[m.ticker], { match: false, failedOn: m.failedOn }),
          )
      : [];
  const ends = [...matches, ...nearMisses]
    .map((r) => r.fiscalYearEnd)
    .filter(Boolean)
    .sort();
  const failedOnLabel = (id) => conditions.find((c) => c.id === id)?.label || id;
  return {
    version: SCREEN_DETAIL_VERSION,
    universeLabel,
    conditions: conditions.map((c) => ({
      id: c.id,
      metric: c.metric,
      label: c.label,
      op: c.op,
      value: c.value ?? null,
    })),
    matches,
    nearMisses: nearMisses.map((r) => ({ ...r, failedOnLabel: failedOnLabel(r.failedOn) })),
    funnel,
    periods: {
      holdings: period13f,
      holdingsPrior: prior13f,
      fiscalYearFrom: ends[0] || null,
      fiscalYearTo: ends[ends.length - 1] || null,
    },
    comparableFilers: num(comparable13f),
    /* Flagged for review, never excluded (operating income above revenue). */
    flags: {
      marginAboveRevenue: [...marginAboveRevenue],
      noFilings: noFilings.length,
    },
    coverage: coverage
      ? {
          status: coverage.status,
          eligible: coverage.eligibleUniverse ?? null,
          evaluated: coverage.evaluatedCount ?? null,
          unchecked: coverage.unchecked ?? 0,
        }
      : null,
    dataQuality: dataQuality || null,
  };
}
