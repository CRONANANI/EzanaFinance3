/**
 * Sonar 6.6: financial performance metrics with explicit contracts. Pure.
 *
 * Each metric declares its formula, inputs, the period it applies to, and what makes it
 * invalid. An invalid ratio (a zero, negative or negligible denominator where that makes it
 * misleading) is null with a reason, never zero.
 *
 * ROIC definition used here: NOPAT / average invested capital, where
 *   NOPAT            = operating income x (1 - effective tax rate, bounded 0 to 40%)
 *   invested capital = total debt + shareholders' equity - cash and short-term investments
 *   average          = (beginning + ending) / 2 over the period (ending only when no
 *                      beginning balance is available, which the result states)
 * This is the financing-side definition; it is not computed when average invested capital
 * is not positive.
 */
import { isNum } from './contracts';

export const METRICS_VERSION = 'metrics-6.6.0';
const ratio = (a, b, { min = 0 } = {}) => (isNum(a) && isNum(b) && b > min ? a / b : null);

export const METRIC_CONTRACTS = {
  revenueGrowth: { label: 'Revenue growth', formula: 'revenue_t / revenue_{t-1} - 1', inputs: ['revenue', 'priorRevenue'], invalid: 'prior revenue not positive' },
  grossMargin: { label: 'Gross margin', formula: 'gross profit / revenue', inputs: ['grossProfit', 'revenue'], invalid: 'revenue not positive' },
  operatingMargin: { label: 'Operating margin', formula: 'operating income / revenue', inputs: ['operatingIncome', 'revenue'], invalid: 'revenue not positive' },
  ebitdaMargin: { label: 'EBITDA margin', formula: '(operating income + D&A) / revenue', inputs: ['operatingIncome', 'da', 'revenue'], invalid: 'revenue not positive' },
  netMargin: { label: 'Net margin', formula: 'net income / revenue', inputs: ['netIncome', 'revenue'], invalid: 'revenue not positive' },
  fcfMargin: { label: 'Free cash flow margin', formula: '(operating cash flow - capex) / revenue', inputs: ['operatingCashFlow', 'capex', 'revenue'], invalid: 'revenue not positive' },
  cashConversion: { label: 'Cash conversion', formula: 'free cash flow / net income', inputs: ['operatingCashFlow', 'capex', 'netIncome'], invalid: 'net income not positive' },
  capexIntensity: { label: 'Capex intensity', formula: 'capex / revenue', inputs: ['capex', 'revenue'], invalid: 'revenue not positive' },
  reinvestmentRate: { label: 'Reinvestment rate', formula: '(capex - D&A + change in working capital) / NOPAT', inputs: ['capex', 'da', 'operatingIncome'], invalid: 'NOPAT not positive' },
  roe: { label: 'Return on equity', formula: 'net income / average equity', inputs: ['netIncome', 'equity'], invalid: 'average equity not positive' },
  roic: { label: 'Return on invested capital', formula: 'NOPAT / average (debt + equity - cash)', inputs: ['operatingIncome', 'totalDebt', 'equity', 'cash'], invalid: 'average invested capital not positive' },
  debtToEquity: { label: 'Debt to equity', formula: 'total debt / equity', inputs: ['totalDebt', 'equity'], invalid: 'equity not positive' },
  netDebt: { label: 'Net debt', formula: 'total debt - cash and short-term investments', inputs: ['totalDebt', 'cash'], unit: 'currency' },
  interestCoverage: { label: 'Interest coverage', formula: 'operating income / interest expense', inputs: ['operatingIncome', 'interestExpense'], invalid: 'interest expense negligible' },
};

const INPUT_LABEL = {
  grossProfit: 'gross profit', revenue: 'revenue', priorRevenue: 'prior-year revenue', operatingIncome: 'operating income', da: 'D&A',
  netIncome: 'net income', operatingCashFlow: 'operating cash flow', capex: 'capex', equity: 'shareholders\' equity', totalDebt: 'total debt',
  cash: 'cash', interestExpense: 'interest expense',
};

const taxRateOf = (p) => {
  if (!isNum(p.incomeTax) || !(p.pretaxIncome > 0)) return null;
  return Math.min(0.4, Math.max(0, p.incomeTax / p.pretaxIncome));
};

/**
 * Metrics for one period. p: current period values (TTM or fiscal year) and the balance
 * sheet at its end; prior: the previous comparable period (same length) and its balance sheet.
 */
export function computeMetrics(p = {}, prior = {}) {
  const out = {};
  const put = (key, value, extra = {}) => {
    const c = METRIC_CONTRACTS[key];
    /* QA Nov 29: an unreported input is "not available", an invalid denominator is "not
       meaningful"; the two are never merged into one message. */
    const missingIn = (c.inputs || []).filter((name) => !isNum(name === 'priorRevenue' ? prior.revenue : p[name]));
    const reason = isNum(value)
      ? null
      : extra.reason || (missingIn.length ? `Not available: ${missingIn.map((x) => INPUT_LABEL[x] || x).join(', ')} not reported.` : c.invalid ? `Not meaningful: ${c.invalid}.` : 'Not computable.');
    out[key] = { key, label: c.label, formula: c.formula, value: isNum(value) ? value : null, reason, version: METRICS_VERSION, ...extra.meta };
  };
  put('revenueGrowth', isNum(p.revenue) && prior.revenue > 0 ? p.revenue / prior.revenue - 1 : null);
  put('grossMargin', ratio(p.grossProfit, p.revenue));
  put('operatingMargin', ratio(p.operatingIncome, p.revenue));
  put('ebitdaMargin', isNum(p.operatingIncome) && isNum(p.da) ? ratio(p.operatingIncome + p.da, p.revenue) : null);
  put('netMargin', ratio(p.netIncome, p.revenue));
  const fcf = isNum(p.operatingCashFlow) && isNum(p.capex) ? p.operatingCashFlow - p.capex : null;
  put('fcfMargin', ratio(fcf, p.revenue));
  put('cashConversion', ratio(fcf, p.netIncome));
  put('capexIntensity', ratio(p.capex, p.revenue));
  const t = taxRateOf(p);
  const nopat = isNum(p.operatingIncome) && t != null ? p.operatingIncome * (1 - t) : null;
  const reinvest = isNum(p.capex) && isNum(p.da) ? p.capex - p.da - (isNum(p.changeInWorkingCapital) ? p.changeInWorkingCapital : 0) : null;
  put('reinvestmentRate', ratio(reinvest, nopat));
  const avg = (a, b) => (isNum(a) && isNum(b) ? (a + b) / 2 : isNum(a) ? a : null);
  const avgEq = avg(p.equity, prior.equity);
  put('roe', ratio(p.netIncome, avgEq), { meta: { averaging: isNum(prior.equity) ? 'beginning and ending equity' : 'ending equity only (no beginning balance)' } });
  const ic = (x) => (isNum(x.totalDebt) && isNum(x.equity) && isNum(x.cash) ? x.totalDebt + x.equity - x.cash : null);
  const avgIc = avg(ic(p), ic(prior));
  put('roic', ratio(nopat, avgIc), { meta: { averaging: ic(prior) != null ? 'beginning and ending invested capital' : 'ending invested capital only', taxRate: t } });
  put('debtToEquity', ratio(p.totalDebt, p.equity));
  put('netDebt', isNum(p.totalDebt) && isNum(p.cash) ? p.totalDebt - p.cash : null);
  const ie = isNum(p.interestExpense) ? Math.abs(p.interestExpense) : null;
  put('interestCoverage', ratio(p.operatingIncome, ie, { min: isNum(p.revenue) ? Math.abs(p.revenue) * 1e-4 : 0 }));
  return out;
}

/**
 * Deterministic findings from two consecutive periods. Each finding states the numbers it
 * rests on; the writer may interpret them but not invent new ones.
 */
export function performanceFindings(cur = {}, prev = {}) {
  const f = [];
  const g = (a, b) => (isNum(a) && b > 0 ? a / b - 1 : null);
  const revG = g(cur.revenue, prev.revenue);
  const fcfC = isNum(cur.operatingCashFlow) && isNum(cur.capex) ? cur.operatingCashFlow - cur.capex : null;
  const fcfP = isNum(prev.operatingCashFlow) && isNum(prev.capex) ? prev.operatingCashFlow - prev.capex : null;
  if (revG != null && revG > 0 && fcfC != null && fcfP != null && fcfC < fcfP)
    f.push({ key: 'revenue_up_fcf_down', text: `Revenue grew ${(revG * 100).toFixed(1)}% while free cash flow fell from ${fcfP.toFixed(0)} to ${fcfC.toFixed(0)}.` });
  const capG = g(cur.capex, prev.capex);
  if (capG != null && revG != null && capG > revG + 0.1)
    f.push({ key: 'capex_outpacing', text: `Capex grew ${(capG * 100).toFixed(1)}% against revenue growth of ${(revG * 100).toFixed(1)}%, reducing near-term free cash flow.` });
  const mC = cur.revenue > 0 && isNum(cur.operatingIncome) ? cur.operatingIncome / cur.revenue : null;
  const mP = prev.revenue > 0 && isNum(prev.operatingIncome) ? prev.operatingIncome / prev.revenue : null;
  const opexG = isNum(cur.revenue) && isNum(cur.operatingIncome) && isNum(prev.revenue) && isNum(prev.operatingIncome) ? g(cur.revenue - cur.operatingIncome, prev.revenue - prev.operatingIncome) : null;
  if (mC != null && mP != null && mC > mP && opexG != null && revG != null && opexG < revG)
    f.push({ key: 'operating_leverage', text: `Operating margin rose from ${(mP * 100).toFixed(1)}% to ${(mC * 100).toFixed(1)}% as costs grew ${(opexG * 100).toFixed(1)}% against revenue growth of ${(revG * 100).toFixed(1)}%.` });
  const debtG = g(cur.totalDebt, prev.totalDebt);
  const oiG = g(cur.operatingIncome, prev.operatingIncome);
  if (debtG != null && oiG != null && debtG > oiG + 0.15)
    f.push({ key: 'debt_outpacing', text: `Debt grew ${(debtG * 100).toFixed(1)}% against operating income growth of ${(oiG * 100).toFixed(1)}%.` });
  const shG = g(cur.sharesDiluted, prev.sharesDiluted);
  if (shG != null && shG < -0.01)
    f.push({ key: 'buybacks', text: `Diluted shares fell ${(-shG * 100).toFixed(1)}%, lifting per-share results relative to totals.` });
  if (isNum(cur.sbc) && cur.revenue > 0 && cur.sbc / cur.revenue > 0.05)
    f.push({ key: 'sbc', text: `Stock-based compensation was ${((cur.sbc / cur.revenue) * 100).toFixed(1)}% of revenue, a cost to shareholders that free cash flow does not deduct.` });
  return f;
}
