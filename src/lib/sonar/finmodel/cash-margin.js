/**
 * A cash flow model from a revenue path and a cash margin path (Jan 1 2027).
 *
 * The operating-driver model (dcf.js) needs positive operating income, depreciation, capital spending and a
 * beta. A company that makes a loss or has just listed has some of them or none, and used to get no model at
 * all. This one needs revenue, the share of it that ends as free cash flow each year, a discount rate and a
 * growth rate after the forecast. The margin is after tax and reinvestment, so nothing is taken off twice.
 *
 *   value of the business = sum of FCFF_t / (1 + r)^t  +  FCFF_n x (1 + g) / (r - g) / (1 + r)^n
 *
 * Cash flows fall at the end of each year. A missing bridge (cash less debt and other claims) leaves the value
 * of the business alone: no equity value is made up. Pure.
 */
const finite = (x) => typeof x === 'number' && Number.isFinite(x);

/** @returns {{ fcff, presentValues, explicitPV, terminalPV, enterpriseValue, equityValue, terminalShare } | { error }} */
export function runCashMargin({ revenue, fcffMargin, wacc, terminalGrowth, equityBridge = null }) {
  if (!Array.isArray(revenue) || !revenue.length || revenue.length !== fcffMargin?.length)
    return { error: 'Revenue and margin need one value for each year.' };
  if (revenue.some((x) => !finite(x) || x <= 0) || fcffMargin.some((x) => !finite(x)))
    return { error: 'Every year needs positive revenue and a margin.' };
  if (!finite(wacc) || !finite(terminalGrowth) || wacc <= 0 || terminalGrowth <= -1)
    return { error: 'The discount rate or the later growth is out of range.' };
  if (wacc <= terminalGrowth)
    return { error: 'The discount rate has to be above the growth after the forecast.' };
  if (equityBridge !== null && !finite(equityBridge))
    return { error: 'The bridge is not a number.' };
  const fcff = revenue.map((r, i) => r * fcffMargin[i]);
  const last = fcff.at(-1);
  if (last <= 0) return { error: 'Cash flow in the last year has to be positive.' };
  const presentValues = fcff.map((f, i) => f / (1 + wacc) ** (i + 1));
  const explicitPV = presentValues.reduce((s, x) => s + x, 0);
  const terminalPV =
    (last * (1 + terminalGrowth)) / (wacc - terminalGrowth) / (1 + wacc) ** fcff.length;
  const enterpriseValue = explicitPV + terminalPV;
  return {
    fcff,
    presentValues,
    explicitPV,
    terminalPV,
    enterpriseValue,
    equityValue: equityBridge === null ? null : enterpriseValue + equityBridge,
    terminalShare: enterpriseValue > 0 ? terminalPV / enterpriseValue : null,
  };
}

/** One multiple on every year of revenue at which the model equals a market value. Everything else is held. */
export function reverseRevenueScale(base, marketEquity) {
  if (!finite(marketEquity) || marketEquity <= 0 || !finite(base?.equityBridge)) return null;
  const r = runCashMargin(base);
  const targetEV = marketEquity - base.equityBridge;
  if (r.error || targetEV <= 0 || r.enterpriseValue <= 0) return null;
  const scale = targetEV / r.enterpriseValue;
  return { scale, targetEV, requiredRevenue: base.revenue.map((x) => x * scale) };
}

/** A multiple only where the figure below the line is positive: no P/E on a loss. */
export const positiveMultiple = (value, denominator) =>
  finite(value) && value > 0 && finite(denominator) && denominator > 0 ? value / denominator : null;

export function median(values) {
  const a = (values || []).filter(finite).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/**
 * Value of a bank, insurer or broker: book value plus what it earns above its cost of equity.
 * Debt is such a company's raw material, so a cash flow model of the whole business does not describe it.
 */
export function runResidualIncome({ book, roe, costOfEquity, bookGrowth, lasts = 0 }) {
  if (
    !finite(book) ||
    book <= 0 ||
    !Array.isArray(roe) ||
    !roe.length ||
    roe.some((x) => !finite(x))
  )
    return { error: 'Book value has to be positive.' };
  if (!finite(costOfEquity) || costOfEquity <= 0 || !finite(bookGrowth) || bookGrowth <= -1)
    return { error: 'The cost of equity is out of range.' };
  let b = book;
  let pv = 0;
  const excess = roe.map((r, i) => {
    const x = (r - costOfEquity) * b;
    pv += x / (1 + costOfEquity) ** (i + 1);
    b *= 1 + bookGrowth;
    return x;
  });
  /* `lasts`: the share of the extra return still earned in each year after. */
  if (lasts > 0 && lasts < 1)
    pv += (excess.at(-1) * lasts) / (1 + costOfEquity - lasts) / (1 + costOfEquity) ** roe.length;
  return { excess, pvExcess: pv, equityValue: book + pv, priceToBook: (book + pv) / book };
}
