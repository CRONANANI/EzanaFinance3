/**
 * The reported figures every forward-looking method starts from (Phase VI, Dec 28 2026).
 *
 * All flows come from one period: the last four quarters where every one of them is filed, else the last
 * fiscal year. Two periods are never mixed in one calculation. Nothing is filled in: a figure that was not
 * read is null, and a method that needs it says so.
 *
 * Pure: it reads the panels a run already has.
 */
import { ok } from './figures.js';

const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const list = (x) => (Array.isArray(x) ? x.filter(Boolean) : []);
const days = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
const FLOWS = [
  'revenue',
  'gross_profit',
  'operating_income',
  'net_income',
  'operating_cash_flow',
  'capex',
  'depreciation',
  'sbc',
  'dividends_paid',
  'buybacks',
];

function window(rows) {
  const q = list(rows)
    .filter((r) => r.periodEnd && num(r.revenue) != null)
    .sort((a, b) => String(b.periodEnd).localeCompare(String(a.periodEnd)))
    .slice(0, 4);
  return q.length === 4 && days(q[0].periodEnd, q[3].periodEnd) < 290 ? q : null;
}
/** Quarters of the two panels that hold them, joined by the day they end. */
function joined(a, b) {
  const m = new Map();
  for (const r of [...list(a), ...list(b)]) {
    const k = String(r.periodEnd).slice(0, 10);
    const had = m.get(k) || {};
    m.set(k, {
      ...had,
      ...Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)),
      periodEnd: k,
    });
  }
  return [...m.values()];
}

/** @returns {object|null} null without revenue for a year */
export function baseOf(panels, { ticker = null, name = null } = {}) {
  const p = panels || {};
  const quarters = joined(p.financials?.quarters, p.capex?.quarters);
  const years = joined(p.financials?.years, p.capex?.years).sort((a, b) =>
    b.periodEnd.localeCompare(a.periodEnd),
  );
  const q = window(quarters);
  const use = q || (years[0] ? [years[0]] : null);
  if (!use || !(num(use[0].revenue) != null)) return null;
  const sum = (k) =>
    use.every((r) => num(r[k]) != null) ? use.reduce((s, r) => s + Number(r[k]), 0) : null;
  const f = Object.fromEntries(FLOWS.map((k) => [k, sum(k)]));
  const end = use[0].periodEnd;
  const e = list(p.financials?.earningsBase).find((x) => x.periodEnd === end) || null;
  if (f.net_income == null && q && e) f.net_income = num(e.netIncome);
  const x = p.expectations || {};
  const marketCap = num(x.marketCap);
  const shares = num(e?.shares);
  const fcf =
    ok(f.operating_cash_flow) && ok(f.capex) ? f.operating_cash_flow - Math.abs(f.capex) : null;
  const b = p.balanceSheet || {};
  const fy = years.filter((r) => num(r.revenue) != null);
  const growthOf = (k) =>
    fy
      .slice(0, 4)
      .map((r, i) =>
        fy[i + 1] &&
        num(fy[i + 1][k]) > 0 &&
        num(r[k]) != null &&
        days(r.periodEnd, fy[i + 1].periodEnd) < 380
          ? { end: r.periodEnd, value: Number(r[k]) / Number(fy[i + 1][k]) - 1 }
          : null,
      )
      .filter(Boolean);
  const eps = ok(f.net_income) && shares > 0 ? f.net_income / shares : null;
  const price = marketCap > 0 && shares > 0 ? marketCap / shares : null;
  return {
    ticker: ticker || p.financials?.ticker || null,
    name: name || p.financials?.name || ticker || 'the company',
    basis: q ? 'four_quarters' : 'fiscal_year',
    period: { end, label: q ? `four quarters to ${end}` : `fiscal year ended ${end}` },
    revenue: f.revenue,
    grossProfit: f.gross_profit,
    operatingIncome: f.operating_income,
    netIncome: f.net_income,
    operatingCashFlow: f.operating_cash_flow,
    capex: ok(f.capex) ? Math.abs(f.capex) : null,
    fcf,
    depreciation: f.depreciation,
    stockPay: f.sbc,
    dividends: ok(f.dividends_paid) ? Math.abs(f.dividends_paid) : null,
    buybacks: ok(f.buybacks) ? Math.abs(f.buybacks) : null,
    margin: ok(f.operating_income) ? f.operating_income / f.revenue : null,
    grossMargin: ok(f.gross_profit) ? f.gross_profit / f.revenue : null,
    shares,
    eps,
    /* Market value over the shares on the latest filing's cover: close to the quoted price, not equal. */
    price,
    priceAsOf: price ? x.asOf || null : null,
    marketCap,
    pe: price && eps > 0 ? price / eps : null,
    cash: num(b.cash),
    debt: b.debtStatus === 'complete' ? num(b.debt) : null,
    partDebt: b.debtStatus && b.debtStatus !== 'complete' ? num(b.debt) : null,
    balanceDate: b.asOf || null,
    estimates: list(x.forward),
    estimatesAsOf: x.asOf || null,
    guidance: p.guidance || null,
    lastYear: fy[0] || null,
    revenueGrowth: growthOf('revenue'),
    marginHistory: fy
      .filter((r) => num(r.operating_income) != null)
      .slice(0, 4)
      .map((r) => ({ end: r.periodEnd, value: Number(r.operating_income) / Number(r.revenue) })),
    quarterYear: yearOnYear(quarters),
    panels: [p.financials ? 'financials' : null, p.capex ? 'capex' : null].filter(Boolean),
  };
}
/** The latest quarter against the same one a year before. */
function yearOnYear(rows) {
  const q = [...rows]
    .filter((r) => num(r.revenue) != null)
    .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  const a = q[0];
  const b =
    a &&
    q.find((r) => days(a.periodEnd, r.periodEnd) > 350 && days(a.periodEnd, r.periodEnd) < 380);
  return a && b && b.revenue > 0
    ? { end: a.periodEnd, before: b.periodEnd, value: a.revenue / b.revenue - 1 }
    : null;
}
