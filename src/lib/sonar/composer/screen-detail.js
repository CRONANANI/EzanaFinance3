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

export const SCREEN_DETAIL_VERSION = 'screen-detail-v2';

/* Data quality (Sonar 6.7 repair, Nov 30 2026). Every row keeps its filed figures and gets a
   status; nothing is dropped and no default floor (revenue, manager count) is applied:
     comparable  the figures are internally consistent and rank with the verified set
     review      kept and shown in the "Pending data review" group, out of the primary ranking
                 and the chart scale: an operating margin above 100% (operating income larger
                 than revenue, usually a sign, scale or concept error in the filing extract)
     invalid     the screen's own measure is missing or not a finite number
   Small bases (a holder count rising from fewer than SMALL_HOLDER_BASE managers, revenue
   under SMALL_REVENUE) stay comparable and carry a disclosure note. */
export const MARGIN_REVIEW_ABOVE = 1;
export const SMALL_HOLDER_BASE = 5;
export const SMALL_REVENUE = 10e6;

export function rowQuality(row, measures = []) {
  const reasons = [];
  const notes = [];
  const m = row.operating_margin;
  const missing = measures.filter((k) => row.values && k in row.values && row.values[k] === null);
  if (missing.length)
    return { status: 'invalid', reasons: [`not computed: ${missing.join(', ')}`], notes };
  /* The reason names the anomaly actually found: income above revenue is a different check
     from a loss larger than revenue (both are review triggers, neither is declared invalid). */
  const why = (v, when) =>
    v > MARGIN_REVIEW_ABOVE
      ? `${when} operating income larger than revenue as filed (margin above 100%)`
      : `${when} operating loss larger than revenue as filed (margin below -100%)`;
  if (m !== null && Math.abs(m) > MARGIN_REVIEW_ABOVE) reasons.push(why(m, 'latest year:'));
  const pm = row.operating_margin_prior;
  if (pm !== null && Math.abs(pm) > MARGIN_REVIEW_ABOVE) reasons.push(why(pm, 'prior year:'));
  if (row.holders_prior !== null && row.holders_prior < SMALL_HOLDER_BASE)
    notes.push(
      `small holder base: ${row.holders_prior} to ${row.holders_now ?? 'n/a'} 13F managers`,
    );
  if (row.revenue !== null && row.revenue < SMALL_REVENUE)
    notes.push('small revenue base (under $10M), so the margin moves on small amounts');
  return { status: reasons.length ? 'review' : 'comparable', reasons, notes };
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/* Registry names come as filed ("MICRON TECHNOLOGY INC", "NVE CORP /NEW/"). The reader sees
   the company's plain name: the legal suffix and registry markers dropped, an all-capitals
   name in title case, short acronyms and known brand spellings kept. */
const LEGAL =
  /\b(inc|incorporated|corp|corporation|co|company|ltd|limited|plc|llc|lp|nv|n\.v|sa|s\.a|ag|se|holdings?|group holding)\b\.?/gi;
const BRAND = { NVIDIA: 'NVIDIA', AMD: 'AMD', ASML: 'ASML', NXP: 'NXP', ON: 'ON', IBM: 'IBM' };
export function displayName(raw) {
  let n = String(raw || '')
    .replace(/\/[a-z]{2,}\/?/gi, ' ')
    .replace(/[,.]+/g, ' ');
  n = n.replace(LEGAL, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return null;
  if (n === n.toUpperCase())
    n = n
      .split(' ')
      .map((w) =>
        BRAND[w] || (w.length <= 3 && /^[A-Z]+$/.test(w))
          ? BRAND[w] || w
          : w[0] + w.slice(1).toLowerCase(),
      )
      .join(' ');
  return n;
}

/** One company's figures, as the dashboard reads them. */
function companyRow(ticker, v = {}, extra = {}) {
  return {
    ticker,
    name: displayName(v.name),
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

function withQuality(row, measures) {
  return { ...row, quality: rowQuality(row, measures) };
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
  /* Every qualifying company, as the screen ranked it; then the verified comparable subset
     (ranked 1..n in the same order) and the rows held for data review. */
  const measures = conditions.map((c) => SCREEN_MEASURES[c.metric]?.key).filter(Boolean);
  const qualifying = matchOrder.map((t, i) =>
    withQuality(companyRow(t, values[t], { screenRank: i + 1, match: true }), measures),
  );
  const matches = qualifying
    .filter((r) => r.quality.status === 'comparable')
    .map((r, i) => ({ ...r, rank: i + 1 }));
  const reviewMatches = qualifying
    .filter((r) => r.quality.status !== 'comparable')
    .map((r) => ({ ...r, rank: null }));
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
            withQuality(
              companyRow(m.ticker, values[m.ticker], { match: false, failedOn: m.failedOn }),
              [],
            ),
          )
      : [];
  const ends = [...qualifying, ...nearMisses]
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
    reviewMatches,
    qualifyingCount: qualifying.length,
    verifiedCount: matches.length,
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
          classification: coverage.classification || null,
        }
      : null,
    dataQuality: dataQuality || null,
  };
}
