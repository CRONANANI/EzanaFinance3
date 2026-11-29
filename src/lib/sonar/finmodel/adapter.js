/**
 * Sonar 6.6: the bridge from Sonar's valuation data to the financial modelling engine.
 * Pure. Builds a model spec from the deep valuation inputs (valuation-model-v2's dcfInputs
 * and history) with every assumption labelled by origin, then runs the parts of the engine
 * the question needs: the DCF, WACC, scenarios, sensitivities, driver attribution,
 * comparable multiples, performance metrics and the applicability check.
 *
 * The base spec reproduces the valuation-model-v2 DCF exactly (same growth fade, flat margin,
 * capex path, working-capital convention, Gordon terminal on the final year with the terminal
 * capex intensity, market-weight WACC and bridge), so the two never disagree on the same
 * inputs. scripts/check-sonar-6-6.mjs pins that.
 */
import { ASSUMPTION_SOURCE, ENGINE_VERSION, ISSUE, LINEAGE, STATUS, assumption, isNum, worstStatus } from './contracts';
import { computeWacc } from './wacc';
import { fade, forecastLineage, runDcf } from './dcf';
import { attributeChange, runScenarios, scenarioSpec, standardSensitivities, withAssumptions } from './analysis';
import { compareValuation, selectPeers } from './comps';
import { modelApplicability } from './applicability';
import { computeMetrics, performanceFindings } from './metrics';
import { planModelling } from './plan';
import { applyAssumptionChanges } from './followup';
import { diffSnapshots, snapshot } from './snapshot';

export const DEFAULT_ERP = 0.05;
export const DEFAULT_NWC = 0.02;

const SRC = {
  reported: ASSUMPTION_SOURCE.OBSERVED,
  market: ASSUMPTION_SOURCE.OBSERVED,
  assumption: ASSUMPTION_SOURCE.DEFAULT,
  scenario: ASSUMPTION_SOURCE.ILLUSTRATIVE,
  override: ASSUMPTION_SOURCE.USER,
};

/**
 * The model spec from valuation-model-v2 inputs.
 * meta: { ticker, name, cik, currency, priceCurrency, treasuryDate, sharesAsOf, valuationDate,
 *         baselinePeriod, industry, sector }
 */
export function specFromValuationInputs(i, meta = {}, { horizon = 5 } = {}) {
  const currency = meta.currency || null;
  const n = horizon;
  const w = computeWacc({
    currency,
    valuationDate: meta.valuationDate,
    riskFree: { value: i.riskFree, source: ASSUMPTION_SOURCE.OBSERVED, asOf: meta.treasuryDate || null, currency: 'USD', meaning: '10-year US Treasury yield' },
    beta: { value: i.beta, source: ASSUMPTION_SOURCE.OBSERVED, asOf: meta.valuationDate || null },
    erp: { value: i.erp ?? DEFAULT_ERP, source: ASSUMPTION_SOURCE.DEFAULT, note: 'A stated convention, not a market observation.' },
    costOfDebt: { value: i.costOfDebt, source: ASSUMPTION_SOURCE.DERIVED, note: 'Trailing interest expense / total debt, bounded 2% to 12%.' },
    taxRate: i.taxRate,
    equityValue: { value: i.marketCap, asOf: i.priceAsOf || null },
    debtValue: { value: i.debt, source: 'book value as a proxy for market value' },
  });
  const capexEnd = isNum(i.capexTerminalPct) ? i.capexTerminalPct : i.capexPct;
  const spec = {
    entity: { ticker: meta.ticker || null, name: meta.name || null, cik: meta.cik || null },
    currency,
    valuationDate: meta.valuationDate || null,
    baseline: {
      revenue: { value: i.revenue, currency, kind: LINEAGE.DERIVED, source: 'Trailing four quarters from filed statements', derivation: 'sum of the four latest consecutive standalone quarters' },
      period: { label: meta.baselinePeriod ? `TTM to ${meta.baselinePeriod}` : 'Trailing twelve months', end: meta.baselinePeriod || null },
    },
    horizon: n,
    assumptions: {
      growth: assumption(fade(i.startGrowth, i.terminalGrowth, n), SRC[i.growthSource] || ASSUMPTION_SOURCE.DEFAULT, `Starts at ${(i.startGrowth * 100).toFixed(1)}% (${i.growthSource === 'market' ? 'consensus revenue growth for the next fiscal year' : i.growthSource === 'reported' ? 'historical revenue growth' : 'a default'}) and fades linearly to terminal growth.`),
      ebitMargin: assumption(Array.from({ length: n }, () => i.margin), ASSUMPTION_SOURCE.OBSERVED, 'Trailing operating margin, held flat.'),
      taxRate: assumption(Array.from({ length: n }, () => i.taxRate), i.taxSource === 'reported' ? ASSUMPTION_SOURCE.DERIVED : ASSUMPTION_SOURCE.DEFAULT, i.taxSource === 'reported' ? 'Trailing effective tax rate bounded 5% to 35% (accounting tax used as the cash tax proxy; a negative rate is never carried forward).' : 'US statutory rate (no usable reported rate).'),
      daPct: assumption(Array.from({ length: n }, () => i.daPct), ASSUMPTION_SOURCE.OBSERVED, 'Trailing D&A as a share of revenue.'),
      capexPct: assumption(fade(i.capexPct, capexEnd, n), SRC[i.capexSource] || ASSUMPTION_SOURCE.DEFAULT, i.capexNote || 'Trailing capex intensity.'),
      nwcPct: assumption(Array.from({ length: n }, () => (isNum(i.wcPct) ? i.wcPct : DEFAULT_NWC)), ASSUMPTION_SOURCE.DEFAULT, 'Working capital investment of 2% of each year\'s revenue change: a stated convention, because the reported change is too noisy to project.'),
      wacc: w.wacc != null ? assumption(w.wacc, ASSUMPTION_SOURCE.DERIVED, 'CAPM cost of equity and after-tax cost of debt at market equity and book debt weights.') : null,
      terminal: { method: 'perpetuity', growth: i.terminalGrowth, source: ASSUMPTION_SOURCE.DEFAULT, note: 'A stated long-run convention.' },
      midYear: false,
    },
    bridge: {
      cash: isNum(i.cash) ? { value: i.cash, source: 'Latest balance sheet: cash and short-term investments' } : null,
      debt: isNum(i.debt) ? { value: i.debt, source: 'Latest balance sheet: total debt (book value)' } : null,
      minority: isNum(i.minority) && i.minority ? { value: i.minority, source: 'Latest balance sheet: noncontrolling interests' } : null,
    },
    shares: { diluted: i.shares, asOf: meta.sharesAsOf || null, basis: 'diluted' },
    market: i.price > 0 ? { price: i.price, asOf: i.priceAsOf || null, currency: meta.priceCurrency || null, source: i.priceSource || null, adjustment: 'current' } : null,
  };
  return { spec, wacc: w };
}

/** Peer rows with numerator/denominator components (from fetch.js peer statements). */
function compsSubject(meta, i, subjectRow) {
  return {
    ticker: meta.ticker,
    currency: meta.currency,
    industry: meta.industry,
    sector: meta.sector,
    period: { basis: 'ttm', end: meta.baselinePeriod || null },
    priceAsOf: i?.priceAsOf || null,
    marketCap: i?.marketCap ?? subjectRow?.marketCap ?? null,
    debt: i?.debt ?? null,
    cash: i?.cash ?? null,
    minority: i?.minority || null,
    sharesDiluted: i?.shares ?? null,
    revenue: subjectRow?.revenue ?? i?.revenue ?? null,
    ebitda: subjectRow?.ebitda ?? null,
    ebit: subjectRow?.ebit ?? null,
    netIncome: subjectRow?.netIncome ?? null,
    fcf: subjectRow?.fcf ?? null,
    revenueGrowth: subjectRow?.revenueGrowth ?? null,
    operatingMargin: subjectRow?.operatingMargin ?? null,
  };
}

/**
 * The whole 6.6 modelling bundle for one company.
 * x: { inputs (v2 dcfInputs.inputs) | null, missing, history, meta, peers: [component rows],
 *      subjectRow, question, previous (snapshot) }
 */
export function buildModelling({ inputs, missing = [], history = null, meta = {}, peers = [], subjectRow = null, question = '', previous = null }) {
  const plan = planModelling(question);
  const applicability = modelApplicability({ sector: meta.sector, industry: meta.industry, revenue: history?.ttm?.revenue ?? null, operatingIncome: history?.ttm?.operatingIncome ?? null });
  const out = { engineVersion: ENGINE_VERSION, plan, applicability, status: STATUS.COMPLETE, issues: [] };

  /* Performance (always deterministic from the TTM and the prior year window). */
  if (history?.ttm) {
    const map = (x, extra = {}) =>
      x
        ? {
            revenue: x.revenue,
            operatingIncome: x.operatingIncome,
            netIncome: x.netIncome,
            da: x.da,
            capex: x.capex,
            incomeTax: x.incomeTax,
            pretaxIncome: x.incomeBeforeTax,
            interestExpense: x.interestExpense,
            /* operating cash flow is not stored separately: FCF + capex (derived) */
            operatingCashFlow: isNum(x.fcf) && isNum(x.capex) ? x.fcf + x.capex : null,
            changeInWorkingCapital: x.wcChange ?? null,
            sharesDiluted: x.sharesDiluted ?? null,
            ...extra,
          }
        : {};
    const cur = map(history.ttm, { totalDebt: history.current?.debt ?? null, cash: history.current?.cash ?? null, sharesDiluted: history.current?.sharesDiluted ?? null });
    const prev = map(history.ttmYearAgo);
    out.performance = { metrics: computeMetrics(cur, prev), findings: performanceFindings(cur, prev), period: meta.baselinePeriod || null };
  }

  /* DCF. */
  const dcfApplicable = applicability.models.fcff_dcf.supported;
  if (!dcfApplicable) {
    out.dcf = { status: STATUS.UNSUPPORTED, reason: applicability.models.fcff_dcf.reason };
  } else if (!inputs) {
    out.dcf = { status: STATUS.MISSING_INPUT, missing, reason: missing.length ? `Not available: ${missing.join(', ')}.` : 'Inputs unavailable.' };
  } else {
    const { spec: base, wacc } = specFromValuationInputs(inputs, meta);
    out.wacc = wacc;
    let spec = base;
    let applied = [];
    if (plan.changes) {
      const r = applyAssumptionChanges(base, plan.changes);
      spec = r.spec;
      applied = r.applied;
    }
    if (!spec.assumptions.wacc) {
      out.dcf = { status: wacc.status, reason: wacc.note || (wacc.issues || []).map((x) => x.detail).join(' '), missing: wacc.missing || [], spec: snapshot(spec).spec };
    } else {
      const res = runDcf(spec);
      const snap = snapshot(spec, { label: applied.length ? 'Modified by follow-up' : 'Baseline', createdAt: meta.valuationDate || null });
      const baseSnap = snapshot(base, { label: 'Baseline' });
      out.dcf = {
        status: res.status,
        result: res,
        lineage: forecastLineage(spec, res),
        snapshot: snap,
        baseline: applied.length ? { snapshot: baseSnap, result: runDcf(base) } : null,
        applied,
        diff: previous ? diffSnapshots(previous, snap) : applied.length ? diffSnapshots(baseSnap, snap) : null,
      };
      if (res.enterpriseValue != null) {
        out.scenarios = runScenarios(spec);
        out.sensitivity = standardSensitivities(spec);
        const bear = scenarioSpec(spec, out.scenarios.find((s) => s.id === 'bear')?.changes);
        const bull = scenarioSpec(spec, out.scenarios.find((s) => s.id === 'bull')?.changes);
        out.drivers = {
          bearToBase: attributeChange(bear, spec),
          baseToBull: attributeChange(spec, bull),
          ...(applied.length ? { baselineToModified: attributeChange(base, spec) } : {}),
        };
        /* The elevated-capex regression case: hold year-1 capex intensity for the horizon. */
        const cap = spec.assumptions.capexPct?.value || spec.assumptions.capexPct;
        if (Array.isArray(cap) && Math.abs(cap[0] - cap[cap.length - 1]) > 1e-9) {
          const held = withAssumptions(spec, { capexPct: assumption(cap.map(() => cap[0]), ASSUMPTION_SOURCE.ILLUSTRATIVE, 'Capex intensity held at the year-1 level for the whole forecast and the terminal value.') });
          out.capexElevated = { result: runDcf(held), attribution: attributeChange(spec, held) };
        }
      }
    }
  }

  /* Comparables (only with enough peers and only when EV multiples apply). */
  if (peers?.length) {
    const subj = compsSubject(meta, inputs, subjectRow);
    const sel = selectPeers(subj, peers, { max: 6, universeNote: meta.peerUniverse || null });
    const keys = applicability.models.comps_ev.supported ? ['ev_revenue', 'ev_ebitda', 'ev_ebit', 'pe', 'p_fcf', 'fcf_yield'] : applicability.models.comps_equity.supported ? ['pe', 'p_fcf', 'fcf_yield'] : [];
    out.comps = keys.length ? { ...compareValuation(subj, sel.selected, { multiples: keys }), selection: sel.coverage, peerReasons: sel.selected.map((p) => ({ ticker: p.ticker, reasons: p.reasons })) } : { status: STATUS.UNSUPPORTED, reason: 'Unsupported for this business type.' };
  }

  out.status = worstStatus([out.dcf?.status, out.comps?.status].filter(Boolean));
  if (meta.currency && meta.priceCurrency && meta.currency !== meta.priceCurrency)
    out.issues.push({ code: ISSUE.CURRENCY_MISMATCH, detail: `Statements are in ${meta.currency} and the share price is in ${meta.priceCurrency}: per-share comparisons with the price are withheld.` });
  return out;
}

/** Interactive recalculation from a frozen snapshot spec (browser or server, no I/O, no model calls). */
export function recalculate(snapshotSpec, patch = {}) {
  const spec = withAssumptions(snapshotSpec, patch.assumptions || {});
  if (patch.horizon) spec.horizon = patch.horizon;
  const res = runDcf(spec);
  return {
    result: res,
    snapshot: snapshot(spec, { label: 'Modified' }),
    scenarios: res.enterpriseValue != null ? runScenarios(spec) : [],
    sensitivity: res.enterpriseValue != null ? standardSensitivities(spec) : null,
    attribution: res.enterpriseValue != null ? attributeChange(snapshotSpec, spec) : null,
  };
}
