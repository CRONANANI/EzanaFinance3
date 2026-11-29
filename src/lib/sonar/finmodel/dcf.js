/**
 * Sonar 6.6: unlevered enterprise DCF. Pure and deterministic.
 *
 * Per forecast year t = 1..N (explicit, per-year assumption arrays):
 *   revenue_t = revenue_{t-1} x (1 + growth_t)              (revenue_0 = the baseline fact)
 *   EBIT_t    = revenue_t x EBIT margin_t
 *   taxes_t   = max(EBIT_t, 0) x cash tax rate_t            (no tax credit on operating losses)
 *   D&A_t     = revenue_t x D&A share_t
 *   capex_t   = revenue_t x capex share_t                   (capex is a positive outflow)
 *   dNWC_t    = (revenue_t - revenue_{t-1}) x NWC share of the revenue change_t
 *   FCFF_t    = EBIT_t - taxes_t + D&A_t - capex_t - dNWC_t
 *   discount factor_t = 1 / (1 + WACC)^t  (end of year), or ^(t - 0.5) with midYear
 * Terminal value at the end of year N:
 *   perpetuity:    TV = FCFF_N x (1 + g) / (WACC - g)        requires WACC > g (by minSpread)
 *   exit multiple: TV = metric_N x multiple                   EBITDA with EV/EBITDA, revenue
 *                                                              with EV/Revenue, EBIT with EV/EBIT
 *   PV(TV) = TV / (1 + WACC)^N (always end of year N)
 * EV = sum PV(FCFF) + PV(TV). Equity value = EV + cash + non-operating assets - debt -
 * preferred - noncontrolling interests - other senior claims (+/- documented adjustments),
 * only when every claim the bridge needs is present. Per share = equity / diluted shares,
 * only on a verified share basis. Upside against the price only on a verified price basis
 * (source, date, currency, adjustment). Otherwise the enterprise value still stands and the
 * dependent outputs are withheld with a reason.
 */
import {
  ENGINE_VERSION,
  ISSUE,
  LINEAGE,
  STATUS,
  isNum,
  sourceOf,
  valueOf,
  worstStatus,
} from './contracts';

export const DCF_MODEL = 'unlevered_fcff_dcf';
export const MIN_SPREAD = 0.005;
export const TERMINAL_DOMINANT_SHARE = 0.85;
const MAX_HORIZON = 15;
const DAY = 86400000;
export const MAX_PRICE_AGE_DAYS = 10;
export const MAX_SHARES_AGE_DAYS = 200;

const EXIT_METRICS = { ebitda: 'EV/EBITDA', revenue: 'EV/Revenue', ebit: 'EV/EBIT' };

/** Expand a scalar or array assumption to N years; null when the array is the wrong length. */
export function perYear(a, n) {
  const v = valueOf(a);
  if (Array.isArray(v)) return v.length === n && v.every(isNum) ? v.slice() : null;
  return isNum(v) ? Array.from({ length: n }, () => v) : null;
}

/** A linear path from `start` in year 1 to `end` in year N (an explicit fade). */
export function fade(start, end, n) {
  if (n === 1) return [end];
  return Array.from({ length: n }, (_, k) => start + ((end - start) * k) / (n - 1));
}

const days = (a, b) => {
  const x = Date.parse(a || '');
  const y = Date.parse(b || '');
  return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / DAY) : null;
};

/**
 * Is a market price usable against this model's per-share value? It needs a positive price,
 * a named source, an as-of date within MAX_PRICE_AGE_DAYS of the valuation date, the model's
 * currency, and an adjustment basis compatible with the share count (an unadjusted or
 * current-basis price against a recent diluted count, with no split flagged between them).
 */
export function verifyPriceBasis(market, shares, { currency, valuationDate } = {}) {
  const reasons = [];
  if (!market || !(market.price > 0)) reasons.push('No current share price.');
  else {
    if (!market.source) reasons.push('The price has no named source.');
    const a = days(market.asOf, valuationDate);
    if (a == null) reasons.push('The price has no as-of date.');
    else if (a > MAX_PRICE_AGE_DAYS) reasons.push(`The price is ${a} days old.`);
    if (!market.currency) reasons.push('The price currency is unknown.');
    else if (currency && market.currency !== currency)
      reasons.push(`The price is in ${market.currency} but the model is in ${currency}.`);
    if (market.adjustment && !['unadjusted', 'current', 'split_adjusted_current'].includes(market.adjustment))
      reasons.push(`Price adjustment basis "${market.adjustment}" is not compatible with a current share count.`);
    if (market.splitSinceSharesAsOf) reasons.push('A split occurred after the share count date.');
  }
  if (shares) {
    const sa = days(shares.asOf, valuationDate);
    if (sa != null && sa > MAX_SHARES_AGE_DAYS)
      reasons.push(`The diluted share count is ${sa} days old.`);
  }
  return { verified: reasons.length === 0, reasons };
}

/** Validate and expand the assumption set. -> { ok, a, issues } */
export function resolveAssumptions(spec) {
  const n = valueOf(spec.horizon) ?? 5;
  const issues = [];
  if (!Number.isInteger(n) || n < 1 || n > MAX_HORIZON)
    return { ok: false, issues: [{ code: ISSUE.INVALID_ASSUMPTION, detail: `Forecast horizon must be 1 to ${MAX_HORIZON} years.` }] };
  const A = spec.assumptions || {};
  const need = (key, label, check = () => true) => {
    if (A[key] == null) {
      issues.push({ code: ISSUE.INVALID_ASSUMPTION, field: key, detail: `Missing assumption: ${label}.` });
      return null;
    }
    const arr = perYear(A[key], n);
    if (!arr) {
      issues.push({ code: ISSUE.INVALID_ASSUMPTION, field: key, detail: `${label} must be a number or ${n} yearly numbers.` });
      return null;
    }
    const bad = arr.find((v) => !check(v));
    if (bad != null)
      issues.push({ code: ISSUE.INVALID_ASSUMPTION, field: key, detail: `${label} value ${bad} is outside its valid range.` });
    return arr;
  };
  const a = {
    n,
    growth: need('growth', 'revenue growth', (v) => v > -0.9 && v < 3),
    ebitMargin: need('ebitMargin', 'EBIT margin', (v) => v > -2 && v < 1),
    taxRate: need('taxRate', 'cash tax rate', (v) => v >= 0 && v < 0.6),
    daPct: need('daPct', 'D&A share of revenue', (v) => v >= 0 && v < 1),
    capexPct: need('capexPct', 'capex share of revenue', (v) => v >= 0 && v < 2),
    nwcPct: need('nwcPct', 'working capital share of the revenue change', (v) => v > -1 && v < 2),
  };
  const term = A.terminal || {};
  const method = valueOf(term.method);
  if (method === 'perpetuity') {
    if (!isNum(valueOf(term.growth)))
      issues.push({ code: ISSUE.INVALID_ASSUMPTION, field: 'terminal', detail: 'Perpetuity terminal value needs a terminal growth rate.' });
  } else if (method === 'exit_multiple') {
    if (!EXIT_METRICS[valueOf(term.metric)])
      issues.push({ code: ISSUE.INVALID_ASSUMPTION, field: 'terminal', detail: 'Exit multiple needs a metric of ebitda, revenue or ebit (matched to its EV multiple).' });
    if (!(valueOf(term.multiple) > 0))
      issues.push({ code: ISSUE.INVALID_ASSUMPTION, field: 'terminal', detail: 'Exit multiple must be positive.' });
  } else {
    issues.push({ code: ISSUE.INVALID_ASSUMPTION, field: 'terminal', detail: 'Choose a terminal method: perpetuity or exit_multiple.' });
  }
  a.terminal = {
    method,
    growth: valueOf(term.growth),
    metric: valueOf(term.metric),
    multiple: valueOf(term.multiple),
  };
  a.wacc = valueOf(A.wacc);
  if (!isNum(a.wacc) || a.wacc <= 0 || a.wacc >= 0.5)
    issues.push({ code: ISSUE.INVALID_ASSUMPTION, field: 'wacc', detail: 'The discount rate must be between 0% and 50%.' });
  if (method === 'perpetuity' && isNum(a.wacc) && isNum(a.terminal.growth) && a.wacc - a.terminal.growth < MIN_SPREAD)
    issues.push({
      code: ISSUE.INVALID_ASSUMPTION,
      field: 'terminal',
      detail: `WACC (${(a.wacc * 100).toFixed(2)}%) must exceed terminal growth (${(a.terminal.growth * 100).toFixed(2)}%) by at least ${(MIN_SPREAD * 100).toFixed(1)} points.`,
    });
  a.midYear = Boolean(valueOf(A.midYear));
  return { ok: issues.length === 0, a, issues };
}

/**
 * Run the DCF. spec: {
 *   entity: { ticker, cik, name }, currency, valuationDate,
 *   baseline: { revenue: fact|{value,...}, period },  horizon,
 *   assumptions: { growth, ebitMargin, taxRate, daPct, capexPct, nwcPct, wacc, terminal, midYear },
 *   bridge: { cash, nonOperatingAssets, debt, preferred, minority, otherClaims, adjustments: [] },
 *   shares: { diluted, asOf, basis },  market: { price, asOf, currency, source, adjustment },
 *   requireBridge: ['cash','debt'] (claims that must be present for an equity value)
 * }
 */
export function runDcf(spec) {
  const warnings = [];
  const currency = spec.currency || null;
  const base = valueOf(spec.baseline?.revenue);
  if (!currency)
    return failure(spec, STATUS.MISSING_INPUT, [{ code: ISSUE.SOURCE_UNAVAILABLE, detail: 'The reporting currency is unknown.' }]);
  if (spec.baseline?.revenue?.currency && spec.baseline.revenue.currency !== currency)
    return failure(spec, STATUS.INVALID_ASSUMPTIONS, [
      { code: ISSUE.CURRENCY_MISMATCH, detail: `Baseline revenue is in ${spec.baseline.revenue.currency} but the model is in ${currency}.` },
    ]);
  if (!isNum(base))
    return failure(spec, STATUS.MISSING_INPUT, [{ code: ISSUE.MISSING_PERIOD, detail: 'No baseline revenue.' }]);
  if (base <= 0)
    return failure(spec, STATUS.UNSUPPORTED, [{ code: ISSUE.INCOMPATIBLE_TYPE, detail: 'An operating DCF needs positive baseline revenue.' }]);
  const r = resolveAssumptions(spec);
  if (!r.ok) return failure(spec, STATUS.INVALID_ASSUMPTIONS, r.issues);
  const a = r.a;

  const years = [];
  let prev = base;
  let pvSum = 0;
  for (let k = 0; k < a.n; k += 1) {
    const t = k + 1;
    const revenue = prev * (1 + a.growth[k]);
    const ebit = revenue * a.ebitMargin[k];
    const taxes = Math.max(ebit, 0) * a.taxRate[k];
    const da = revenue * a.daPct[k];
    const capex = revenue * a.capexPct[k];
    const dNwc = (revenue - prev) * a.nwcPct[k];
    const fcff = ebit - taxes + da - capex - dNwc;
    const df = 1 / (1 + a.wacc) ** (a.midYear ? t - 0.5 : t);
    const pv = fcff * df;
    pvSum += pv;
    years.push({ year: t, growth: a.growth[k], revenue, ebit, ebitMargin: a.ebitMargin[k], taxes, nopat: ebit - taxes, da, ebitda: ebit + da, capex, dNwc, fcff, discountFactor: df, pv });
    prev = revenue;
  }
  const last = years[years.length - 1];
  let tv;
  let impliedMultiple = null;
  let impliedGrowth = null;
  if (a.terminal.method === 'perpetuity') {
    tv = (last.fcff * (1 + a.terminal.growth)) / (a.wacc - a.terminal.growth);
    impliedMultiple = last.ebitda > 0 ? { metric: 'ebitda', label: 'EV/EBITDA', value: tv / last.ebitda } : null;
  } else {
    const metricValue = last[a.terminal.metric];
    if (!(metricValue > 0))
      return failure(spec, STATUS.INVALID_ASSUMPTIONS, [
        { code: ISSUE.INVALID_CALCULATION, detail: `Final-year ${a.terminal.metric.toUpperCase()} is not positive, so an exit multiple on it is not meaningful.` },
      ], { years });
    tv = metricValue * a.terminal.multiple;
    /* g solving TV = FCFF_N (1 + g) / (WACC - g): g = (TV x WACC - FCFF_N) / (TV + FCFF_N). */
    const g = (tv * a.wacc - last.fcff) / (tv + last.fcff);
    impliedGrowth = isNum(g) && g < a.wacc ? g : null;
  }
  const pvTv = tv / (1 + a.wacc) ** a.n;
  const ev = pvSum + pvTv;
  const terminalShare = ev > 0 ? pvTv / ev : null;
  if (terminalShare != null && terminalShare >= TERMINAL_DOMINANT_SHARE)
    warnings.push({ code: ISSUE.TERMINAL_DOMINANT, detail: `The terminal value is ${(terminalShare * 100).toFixed(0)}% of enterprise value, so the result depends mostly on the terminal assumptions.` });
  const negYears = years.filter((y) => y.fcff < 0).length;
  if (negYears)
    warnings.push({ code: ISSUE.NEGATIVE_FCFF, detail: `Free cash flow is negative in ${negYears} of ${a.n} forecast years; the value rests on later years and the terminal value.` });
  if (!(ev > 0)) {
    return {
      ...envelope(spec, STATUS.PARTIAL, [...warnings, { code: ISSUE.NEGATIVE_FCFF, detail: 'Enterprise value is not positive under these assumptions; no equity or per-share value is reported.' }]),
      years,
      terminal: { method: a.terminal.method, value: tv, pv: pvTv },
      pvForecast: pvSum,
      enterpriseValue: ev,
      equity: null,
      perShare: null,
      market: null,
      assumptions: a,
    };
  }

  /* Bridge: only substantiated claims, each once. */
  const b = spec.bridge || {};
  const required = spec.requireBridge || ['cash', 'debt'];
  const comp = [];
  const missingClaims = [];
  /* Optional claims with no figure are not deducted, and the bridge says so (QA Nov 29): an
     absent figure is disclosed as not reported, never shown as a zero line. */
  const notReported = [];
  const add = (key, label, sign) => {
    const v = valueOf(b[key]);
    if (isNum(v)) comp.push({ key, label, sign, value: v, source: b[key]?.source || null, kind: b[key]?.kind || LINEAGE.REPORTED });
    else if (required.includes(key)) missingClaims.push(label);
    else notReported.push(label);
  };
  add('cash', 'Cash and short-term investments', +1);
  add('nonOperatingAssets', 'Non-operating assets', +1);
  add('debt', 'Debt', -1);
  add('preferred', 'Preferred equity', -1);
  add('minority', 'Noncontrolling interests', -1);
  add('otherClaims', 'Other senior claims', -1);
  for (const adj of b.adjustments || [])
    if (isNum(adj?.value) && adj.label && adj.source)
      comp.push({ key: 'adjustment', label: adj.label, sign: Math.sign(adj.value) || 1, value: Math.abs(adj.value), source: adj.source, kind: LINEAGE.REPORTED });
  const bridgeCurrencyBad = Object.values(b)
    .filter((v) => v && typeof v === 'object' && v.currency)
    .some((v) => v.currency !== currency);
  let equity = null;
  const withheld = [];
  if (bridgeCurrencyBad) withheld.push({ code: ISSUE.CURRENCY_MISMATCH, detail: 'A bridge item is in a different currency from the model.' });
  else if (missingClaims.length)
    withheld.push({ code: ISSUE.MISSING_PERIOD, detail: `Equity value withheld: ${missingClaims.join(', ')} not available.` });
  else equity = ev + comp.reduce((s, c) => s + c.sign * c.value, 0);

  let perShare = null;
  const sh = spec.shares || {};
  if (equity != null) {
    if (!(valueOf(sh.diluted) > 0)) withheld.push({ code: ISSUE.SHARE_BASIS, detail: 'Per-share value withheld: no diluted share count.' });
    else if (sh.basis && sh.basis !== 'diluted') withheld.push({ code: ISSUE.SHARE_BASIS, detail: `Per-share value withheld: share count basis is "${sh.basis}", not diluted.` });
    else if (sh.compatible === false) withheld.push({ code: ISSUE.SHARE_BASIS, detail: 'Per-share value withheld: the share count is not compatible with the model date.' });
    else perShare = equity / valueOf(sh.diluted);
  }
  let market = null;
  if (perShare != null && spec.market) {
    const check = verifyPriceBasis(spec.market, sh, { currency, valuationDate: spec.valuationDate });
    market = check.verified
      ? { price: spec.market.price, asOf: spec.market.asOf, source: spec.market.source, upside: perShare / spec.market.price - 1, verified: true }
      : { price: null, upside: null, verified: false, reasons: check.reasons };
    if (!check.verified) withheld.push({ code: ISSUE.PRICE_UNVERIFIED, detail: `Market comparison withheld: ${check.reasons.join(' ')}` });
  }

  const statuses = [warnings.length || withheld.length ? STATUS.COMPLETE_LIMITED : STATUS.COMPLETE];
  if (equity == null || perShare == null) statuses.push(STATUS.PARTIAL);
  if (market && !market.verified) statuses.push(STATUS.PRICE_UNVERIFIED);
  return {
    ...envelope(spec, worstStatus(statuses), [...warnings, ...withheld]),
    assumptions: a,
    years,
    pvForecast: pvSum,
    terminal: {
      method: a.terminal.method,
      growth: a.terminal.method === 'perpetuity' ? a.terminal.growth : null,
      metric: a.terminal.method === 'exit_multiple' ? a.terminal.metric : null,
      multiple: a.terminal.method === 'exit_multiple' ? a.terminal.multiple : null,
      multipleLabel: a.terminal.method === 'exit_multiple' ? EXIT_METRICS[a.terminal.metric] : null,
      value: tv,
      pv: pvTv,
      shareOfEv: terminalShare,
      impliedMultiple,
      impliedGrowth,
    },
    enterpriseValue: ev,
    bridge: { components: comp, equity, notReported, withheld: withheld.filter((w) => w.code !== ISSUE.PRICE_UNVERIFIED) },
    equity,
    shares: valueOf(sh.diluted) > 0 ? { diluted: valueOf(sh.diluted), asOf: sh.asOf || null, basis: sh.basis || 'diluted' } : null,
    perShare,
    market,
  };
}

function envelope(spec, status, issues) {
  return {
    model: DCF_MODEL,
    engineVersion: ENGINE_VERSION,
    entity: spec.entity || null,
    currency: spec.currency || null,
    valuationDate: spec.valuationDate || null,
    baselinePeriod: spec.baseline?.period || null,
    status,
    issues,
  };
}

function failure(spec, status, issues, extra = {}) {
  return { ...envelope(spec, status, issues), enterpriseValue: null, equity: null, perShare: null, market: null, ...extra };
}

/** The single number a sensitivity or scenario reads from a result. */
export function outputOf(res, key = 'perShare') {
  if (!res) return null;
  if (key === 'enterpriseValue') return isNum(res.enterpriseValue) ? res.enterpriseValue : null;
  if (key === 'equity') return isNum(res.equity) ? res.equity : null;
  return isNum(res.perShare) ? res.perShare : null;
}

/** Lineage rows for the forecast (section 20): what each number derives from. */
export function forecastLineage(spec, res) {
  if (!res?.years?.length) return [];
  const base = spec.baseline?.revenue || {};
  const rows = [
    {
      label: `Baseline revenue (${spec.baseline?.period?.label || 'base period'})`,
      value: valueOf(base),
      kind: base.kind || LINEAGE.REPORTED,
      source: base.source || null,
      derivation: base.kind === LINEAGE.DERIVED ? base.derivation || 'derived from reported quarters' : 'reported',
    },
  ];
  const g = spec.assumptions?.growth;
  res.years.forEach((y, k) => {
    rows.push({
      label: `Revenue, forecast year ${y.year}`,
      value: y.revenue,
      kind: LINEAGE.OUTPUT,
      derivation: `${k === 0 ? 'Baseline revenue' : `Year ${y.year - 1} revenue`} x (1 + ${(y.growth * 100).toFixed(2)}% growth); a model projection, not company guidance`,
      assumptionSource: sourceOf(g),
    });
  });
  return rows;
}
