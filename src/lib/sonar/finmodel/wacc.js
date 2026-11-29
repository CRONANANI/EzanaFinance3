/**
 * Sonar 6.6: discount rate (WACC). Pure.
 *
 *   Cost of equity  ke = rf + beta x ERP (+ explicitly listed extra premia, never silent)
 *   After-tax kd       = kd x (1 - marginal tax rate)
 *   WACC               = E/(D+E) x ke + D/(D+E) x kd after tax
 *
 * Every externally sourced rate carries { value, source, asOf, currency, meaning }. A WACC is
 * not computed from missing, stale or mismatched inputs: the result says which and stops. A
 * user may supply a discount rate instead; it is labelled as theirs, never as a market
 * observation.
 */
import { ASSUMPTION_SOURCE, ISSUE, STATUS, isNum, sourceOf, valueOf } from './contracts';

const DAY = 86400000;
export const MAX_RATE_AGE_DAYS = 31;

function age(asOf, valuationDate) {
  const a = Date.parse(asOf || '');
  const v = Date.parse(valuationDate || '');
  if (!Number.isFinite(a) || !Number.isFinite(v)) return null;
  return Math.round((v - a) / DAY);
}

/**
 * @param {object} x
 *   currency, valuationDate,
 *   riskFree:  { value, source, asOf, currency, meaning }
 *   beta:      { value, source, asOf }
 *   erp:       { value, source, note }
 *   extraPremia: [{ value, label, source }]
 *   costOfDebt: { value, source, note }
 *   taxRate:   decimal (marginal, for the tax shield)
 *   equityValue: { value, asOf, source }   market value of equity
 *   debtValue:   { value, asOf, source }   debt (book value is a documented proxy)
 *   userDiscountRate: { value, note }       optional override, labelled user-provided
 */
export function computeWacc(x = {}) {
  const issues = [];
  const missing = [];
  if (x.userDiscountRate && isNum(valueOf(x.userDiscountRate))) {
    const r = valueOf(x.userDiscountRate);
    if (r <= 0 || r >= 0.5)
      return {
        status: STATUS.INVALID_ASSUMPTIONS,
        wacc: null,
        issues: [{ code: ISSUE.INVALID_ASSUMPTION, detail: 'The discount rate must be between 0% and 50%.' }],
      };
    return {
      status: STATUS.COMPLETE,
      wacc: r,
      method: 'user_discount_rate',
      source: ASSUMPTION_SOURCE.USER,
      note: x.userDiscountRate.note || 'Discount rate supplied by the user, not a market-derived WACC.',
      components: null,
      issues,
    };
  }
  const rf = valueOf(x.riskFree);
  const beta = valueOf(x.beta);
  const erp = valueOf(x.erp);
  if (!isNum(rf)) missing.push('risk-free rate');
  if (!isNum(beta)) missing.push('beta');
  if (!isNum(erp)) missing.push('equity risk premium');
  if (x.riskFree && x.riskFree.currency && x.currency && x.riskFree.currency !== x.currency)
    issues.push({
      code: ISSUE.CURRENCY_MISMATCH,
      detail: `The risk-free rate is a ${x.riskFree.currency} yield but the model is in ${x.currency}.`,
    });
  const rfAge = age(x.riskFree?.asOf, x.valuationDate);
  if (rfAge != null && rfAge > MAX_RATE_AGE_DAYS)
    issues.push({ code: ISSUE.STALE_PRICE, detail: `The risk-free rate observation is ${rfAge} days old.` });
  if (missing.length)
    return {
      status: STATUS.MISSING_INPUT,
      wacc: null,
      missing,
      issues,
      note: 'A market WACC needs a risk-free rate, a beta and an equity risk premium. A user-supplied discount rate can be used instead.',
    };
  if (issues.some((i) => i.code === ISSUE.CURRENCY_MISMATCH))
    return { status: STATUS.INVALID_ASSUMPTIONS, wacc: null, issues };

  const premia = (x.extraPremia || []).filter((p) => isNum(valueOf(p)));
  const ke = rf + beta * erp + premia.reduce((s, p) => s + valueOf(p), 0);
  const E = valueOf(x.equityValue);
  const D = valueOf(x.debtValue);
  const kd = valueOf(x.costOfDebt);
  const t = valueOf(x.taxRate);
  let wacc;
  let we = 1;
  let wd = 0;
  let kdAfterTax = null;
  let weights = 'equity_only';
  if (isNum(E) && E > 0 && isNum(D) && D >= 0 && isNum(kd) && isNum(t)) {
    we = E / (E + D);
    wd = D / (E + D);
    kdAfterTax = kd * (1 - t);
    wacc = we * ke + wd * kdAfterTax;
    weights = 'market_equity_book_debt';
  } else {
    wacc = ke;
    issues.push({
      code: ISSUE.PARTIAL_REPORTING,
      detail:
        'No market value of equity, debt or cost of debt to weight: the discount rate is the cost of equity alone.',
    });
  }
  if (!(wacc > 0) || wacc >= 0.5)
    return {
      status: STATUS.INVALID_ASSUMPTIONS,
      wacc: null,
      issues: [...issues, { code: ISSUE.INVALID_CALCULATION, detail: 'The computed discount rate is outside 0% to 50%.' }],
    };
  return {
    status: issues.length ? STATUS.COMPLETE_LIMITED : STATUS.COMPLETE,
    wacc,
    method: 'capm_wacc',
    weights,
    components: {
      riskFree: { value: rf, source: sourceOf(x.riskFree, ASSUMPTION_SOURCE.OBSERVED), asOf: x.riskFree?.asOf || null, currency: x.riskFree?.currency || null, meaning: x.riskFree?.meaning || null },
      beta: { value: beta, source: sourceOf(x.beta, ASSUMPTION_SOURCE.OBSERVED), asOf: x.beta?.asOf || null, note: 'A beta is an estimate, not a stable or objective quantity.' },
      erp: { value: erp, source: sourceOf(x.erp), note: x.erp?.note || null },
      extraPremia: premia.map((p) => ({ value: valueOf(p), label: p.label || 'Additional premium', source: sourceOf(p, ASSUMPTION_SOURCE.USER) })),
      costOfEquity: ke,
      costOfDebt: isNum(kd) ? kd : null,
      costOfDebtAfterTax: kdAfterTax,
      taxRate: isNum(t) ? t : null,
      equityWeight: we,
      debtWeight: wd,
    },
    issues,
  };
}
