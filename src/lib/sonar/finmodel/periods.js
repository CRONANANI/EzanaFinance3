/**
 * Sonar 6.6: canonical financial inputs and fiscal-period handling. Pure.
 *
 * Duration facts (revenue, income, cash flows) and instant facts (balance sheet) are kept
 * apart. A duration fact is classified by its length: a quarter (about 3 months), a
 * year-to-date half or nine months, or a fiscal year. Quarterly values are reconstructed
 * only from facts of the same fiscal year:
 *   Q1 = the 3-month fact
 *   Q2 = the 3-month fact, else H1 YTD - Q1
 *   Q3 = the 3-month fact, else 9M YTD - H1 YTD (or - Q1 - Q2)
 *   Q4 = the 3-month fact, else fiscal year - 9M YTD (or - Q1 - Q2 - Q3)
 * A year-to-date cash flow is never read as a standalone quarter. TTM is the sum of the four
 * latest consecutive standalone quarters (each ending about three months after the one
 * before); otherwise it is unavailable. The annual figure is never added to quarters.
 *
 * Cross-company comparisons label each company's own fiscal period. A "TTM as of" alignment
 * requires every company's latest quarter to end within 92 days of the others; otherwise the
 * comparison says the periods are staggered.
 *
 * Historical succession: series from different CIKs are merged only through a verified
 * succession record, with its effective date: predecessor observations before it, successor
 * observations from it (the successor wins an overlapping period). Ticker reuse is not
 * succession. Without a verified record, a second CIK's observations are withheld as an
 * entity conflict.
 */
import { ISSUE, LINEAGE, fact, isNum } from './contracts';

const DAY = 86400000;
const t = (d) => Date.parse(String(d || '').slice(0, 10));
const daysBetween = (a, b) => Math.round((t(b) - t(a)) / DAY);

/** Duration class of a fact from its start and end dates. */
export function durationClass(start, end) {
  if (!start || !end) return 'instant';
  const d = daysBetween(start, end) + 1;
  if (d >= 80 && d <= 100) return 'quarter';
  if (d >= 170 && d <= 195) return 'h1';
  if (d >= 260 && d <= 285) return 'nine_months';
  if (d >= 350 && d <= 380) return 'year';
  return 'irregular';
}

/** FMP statement field -> canonical concept, statement and sign rule. */
export const FMP_CONCEPTS = {
  revenue: { field: 'revenue', statement: 'income' },
  costOfRevenue: { field: 'costOfRevenue', statement: 'income' },
  grossProfit: { field: 'grossProfit', statement: 'income' },
  researchAndDevelopment: { field: 'researchAndDevelopmentExpenses', statement: 'income' },
  sga: { field: 'sellingGeneralAndAdministrativeExpenses', statement: 'income' },
  operatingIncome: { field: 'operatingIncome', statement: 'income' },
  interestExpense: { field: 'interestExpense', statement: 'income' },
  pretaxIncome: { field: 'incomeBeforeTax', statement: 'income' },
  incomeTax: { field: 'incomeTaxExpense', statement: 'income' },
  netIncome: { field: 'netIncome', statement: 'income' },
  epsDiluted: { field: 'epsDiluted', alt: 'epsdiluted', statement: 'income', unit: 'per_share' },
  sharesDiluted: { field: 'weightedAverageShsOutDil', statement: 'income', unit: 'shares' },
  operatingCashFlow: { field: 'operatingCashFlow', alt: 'netCashProvidedByOperatingActivities', statement: 'cashflow' },
  capex: { field: 'capitalExpenditure', statement: 'cashflow', sign: 'outflow_positive' },
  da: { field: 'depreciationAndAmortization', statement: 'cashflow' },
  sbc: { field: 'stockBasedCompensation', statement: 'cashflow' },
  changeInWorkingCapital: { field: 'changeInWorkingCapital', statement: 'cashflow' },
  cash: { field: 'cashAndShortTermInvestments', alt: 'cashAndCashEquivalents', statement: 'balance', instant: true },
  totalDebt: { field: 'totalDebt', statement: 'balance', instant: true },
  longTermDebt: { field: 'longTermDebt', statement: 'balance', instant: true },
  shortTermDebt: { field: 'shortTermDebt', statement: 'balance', instant: true },
  totalAssets: { field: 'totalAssets', statement: 'balance', instant: true },
  totalLiabilities: { field: 'totalLiabilities', statement: 'balance', instant: true },
  equity: { field: 'totalStockholdersEquity', statement: 'balance', instant: true },
  minority: { field: 'minorityInterest', statement: 'balance', instant: true },
  currentAssets: { field: 'totalCurrentAssets', statement: 'balance', instant: true },
  currentLiabilities: { field: 'totalCurrentLiabilities', statement: 'balance', instant: true },
};

/**
 * Capex sign convention: providers report capital expenditure as a negative cash flow. The
 * canonical value is the positive outflow. A positive reported capex (an unusual sign) is
 * kept as reported and flagged rather than flipped.
 */
export function normalizeSign(concept, value) {
  if (!isNum(value)) return { value: null, flag: null };
  if (FMP_CONCEPTS[concept]?.sign === 'outflow_positive')
    return value <= 0 ? { value: -value, flag: null } : { value, flag: 'reported_positive_outflow' };
  return { value, flag: null };
}

/**
 * Canonical facts from FMP quarterly statements (already standalone quarters in FMP).
 * Each fact keeps its provenance. Missing fields stay missing (never zero).
 */
export function canonicalFromFmp({ income = [], cashflow = [], balance = [] } = {}, { ticker = null, cik = null } = {}) {
  const facts = [];
  const rows = { income, cashflow, balance };
  for (const [concept, def] of Object.entries(FMP_CONCEPTS)) {
    for (const r of rows[def.statement] || []) {
      const raw = r?.[def.field] ?? (def.alt ? r?.[def.alt] : undefined);
      const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
      if (!isNum(n)) continue;
      const s = normalizeSign(concept, n);
      const end = String(r.date || '').slice(0, 10);
      facts.push({
        ...fact(s.value, {
          concept,
          sourceConcept: def.field,
          unit: def.unit || 'currency',
          currency: r.reportedCurrency || null,
          periodStart: def.instant ? null : quarterStart(end),
          periodEnd: end,
          fiscalYear: r.fiscalYear ?? r.calendarYear ?? null,
          fiscalQuarter: r.period || null,
          filed: r.filingDate || r.fillingDate || null,
          accession: r.accessionNumber || null,
          cik: r.cik || cik,
          ticker: r.symbol || ticker,
          statement: def.statement,
          source: 'fmp',
        }),
        duration: def.instant ? 'instant' : 'quarter',
        signFlag: s.flag,
      });
    }
  }
  return facts;
}

function quarterStart(end) {
  const d = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCMonth(d.getUTCMonth() - 3);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Reconstruct standalone quarters for one concept from duration facts of mixed lengths
 * (SEC-style: { value, periodStart, periodEnd, fiscalYear, fiscalQuarter }).
 * -> [{ fiscalYear, quarter: 1..4, periodEnd, value, derived: bool, derivation }]
 */
export function reconstructQuarters(facts) {
  const byYear = new Map();
  for (const f of facts || []) {
    if (!isNum(f.value) || f.fiscalYear == null) continue;
    const cls = f.duration || durationClass(f.periodStart, f.periodEnd);
    if (!byYear.has(f.fiscalYear)) byYear.set(f.fiscalYear, {});
    const y = byYear.get(f.fiscalYear);
    const q = String(f.fiscalQuarter || '').toUpperCase();
    if (cls === 'quarter') y[`q${q.replace('Q', '') || '?'}`] = f;
    else if (cls === 'h1') y.h1 = f;
    else if (cls === 'nine_months') y.m9 = f;
    else if (cls === 'year') y.fy = f;
  }
  const out = [];
  for (const [fy, y] of [...byYear.entries()].sort((a, b) => a[0] - b[0])) {
    const v = (f) => (f && isNum(f.value) ? f.value : null);
    const q1 = v(y.q1);
    const q2 = v(y.q2) ?? (v(y.h1) != null && q1 != null ? v(y.h1) - q1 : null);
    const h1 = v(y.h1) ?? (q1 != null && q2 != null ? q1 + q2 : null);
    const q3 = v(y.q3) ?? (v(y.m9) != null && h1 != null ? v(y.m9) - h1 : null);
    const m9 = v(y.m9) ?? (h1 != null && q3 != null ? h1 + q3 : null);
    const q4 = v(y.q4) ?? (v(y.fy) != null && m9 != null ? v(y.fy) - m9 : null);
    const ends = {
      1: y.q1?.periodEnd || null,
      2: y.q2?.periodEnd || y.h1?.periodEnd || null,
      3: y.q3?.periodEnd || y.m9?.periodEnd || null,
      4: y.q4?.periodEnd || y.fy?.periodEnd || null,
    };
    const push = (n, val, direct, how) =>
      val != null && ends[n] && out.push({ fiscalYear: fy, quarter: n, periodEnd: ends[n], value: val, derived: !direct, derivation: direct ? 'reported quarter' : how });
    push(1, q1, true, null);
    push(2, q2, v(y.q2) != null, 'H1 year-to-date minus Q1');
    push(3, q3, v(y.q3) != null, 'nine-month year-to-date minus H1');
    push(4, q4, v(y.q4) != null, 'fiscal year minus nine-month year-to-date');
  }
  return out;
}

/**
 * TTM from standalone quarters (newest last or any order).
 * -> { value, periodEnd, quarters, derived, status } | { value: null, status, reason }
 */
export function ttm(quarters) {
  const q = [...(quarters || [])].filter((x) => isNum(x.value) && x.periodEnd).sort((a, b) => t(a.periodEnd) - t(b.periodEnd));
  if (q.length < 4) return { value: null, status: ISSUE.MISSING_PERIOD, reason: `Only ${q.length} standalone quarter(s) available.` };
  const last4 = q.slice(-4);
  for (let i = 1; i < 4; i += 1) {
    const gap = daysBetween(last4[i - 1].periodEnd, last4[i].periodEnd);
    if (gap < 80 || gap > 100)
      return { value: null, status: ISSUE.MISSING_PERIOD, reason: `The latest four quarters are not consecutive (${gap} days between ${last4[i - 1].periodEnd} and ${last4[i].periodEnd}).` };
  }
  return {
    value: last4.reduce((s, x) => s + x.value, 0),
    periodEnd: last4[3].periodEnd,
    periodStart: last4[0].periodStart || null,
    quarters: last4.map((x) => x.periodEnd),
    derived: last4.some((x) => x.derived),
    kind: LINEAGE.DERIVED,
    derivation: 'sum of the four latest consecutive standalone quarters',
    status: 'ok',
  };
}

/** Year-over-year growth between two values of the same period length. */
export function growth(current, prior) {
  if (!isNum(current) || !isNum(prior)) return { value: null, reason: 'Missing period.' };
  if (prior <= 0) return { value: null, reason: 'Prior-period value is not positive; growth is not meaningful.' };
  return { value: current / prior - 1 };
}

/**
 * Align companies for a comparison. companies: [{ ticker, fiscalYearEnd: 'MM-DD',
 * latestQuarterEnd, ttm: { value, periodEnd } }].
 */
export function alignPeriods(companies, { maxStaggerDays = 92 } = {}) {
  const ends = companies.map((c) => c.ttm?.periodEnd || c.latestQuarterEnd).filter(Boolean);
  if (!ends.length) return { aligned: false, basis: null, note: 'No periods to align.' };
  const lo = Math.min(...ends.map(t));
  const hi = Math.max(...ends.map(t));
  const stagger = Math.round((hi - lo) / DAY);
  return {
    aligned: stagger <= maxStaggerDays,
    basis: 'ttm_as_of_latest_quarter',
    staggerDays: stagger,
    periods: companies.map((c) => ({ ticker: c.ticker, periodEnd: c.ttm?.periodEnd || c.latestQuarterEnd || null, fiscalYearEnd: c.fiscalYearEnd || null })),
    note:
      stagger <= maxStaggerDays
        ? `Each company's trailing twelve months to its own latest quarter; period ends differ by up to ${stagger} days.`
        : `Period ends differ by ${stagger} days, more than one quarter: the trailing figures are staggered and not directly comparable.`,
  };
}

/**
 * Merge per-CIK series through verified successions.
 * series: { [cik]: [{ periodEnd, value, ... }] }
 * successions: [{ predecessorCik, successorCik, effectiveDate, verified }]
 * -> { observations, withheld: [{ cik, reason }], discontinuities: [] }
 */
export function mergeSuccession(series, successions = [], { currentCik }) {
  const observations = [];
  const withheld = [];
  const used = new Set([currentCik]);
  const chain = [];
  let cur = currentCik;
  for (;;) {
    const link = successions.find((s) => s.successorCik === cur);
    if (!link) break;
    if (!link.verified) {
      withheld.push({ cik: link.predecessorCik, reason: 'Succession to this registrant is not verified; its history is withheld.' });
      break;
    }
    chain.push(link);
    used.add(link.predecessorCik);
    cur = link.predecessorCik;
  }
  for (const cik of Object.keys(series)) {
    if (!used.has(cik) && !withheld.some((w) => w.cik === cik))
      withheld.push({ cik, reason: 'Entity conflict: another CIK reports for this company without a verified succession record. Ticker reuse is not succession.', code: ISSUE.ENTITY_CONFLICT });
  }
  const own = (series[currentCik] || []).map((o) => ({ ...o, cik: currentCik }));
  observations.push(...own);
  const seen = new Set(own.map((o) => o.periodEnd));
  let boundary = null;
  for (const link of chain) {
    boundary = link.effectiveDate;
    for (const o of series[link.predecessorCik] || []) {
      if (t(o.periodEnd) >= t(boundary)) continue; // successor era: the successor's filing wins
      if (seen.has(o.periodEnd)) continue;
      seen.add(o.periodEnd);
      observations.push({ ...o, cik: link.predecessorCik, viaSuccession: link.effectiveDate });
    }
  }
  observations.sort((a, b) => t(a.periodEnd) - t(b.periodEnd));
  return {
    observations,
    withheld,
    discontinuities: chain.map((l) => ({ at: l.effectiveDate, from: l.predecessorCik, to: l.successorCik, note: 'Registrant changed; accounting may not be continuous across this date.' })),
  };
}
