/**
 * The valuation model's results as computed metrics (Nov 28 2026). The deep valuation
 * model (DCF, scenarios, sensitivity) was shown to the reader as a panel but never given to
 * the specialists or the writer, so a deep "Run a DCF" answer said no DCF could be run while
 * the panel beside it showed one. As metrics the figures are citable (M:id) and pass the
 * same number checks as every other calculation. Pure.
 */
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const r4 = (v) => (Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null);

export function valuationMetrics(valuation) {
  if (!valuation || typeof valuation !== 'object') return [];
  const out = [];
  const period = valuation.asOf ? { label: `as of ${valuation.asOf}` } : null;
  const method = `Ezana valuation model (${valuation.version || 'valuation-model'})`;
  const add = (id, label, value, unit, how) => {
    if (value == null || !Number.isFinite(value)) return;
    out.push({
      id,
      label,
      value,
      unit,
      method: `${method}: ${how}`,
      inputs: ['valuation_model'],
      period,
      classification: 'calculated_result',
    });
  };
  /* Nov 29 2026: reported free cash flow by fiscal year (OCF minus capex, filed statements),
     each with its own period, so the writer can cite history without borrowing the model's
     FCFF. */
  for (const h of valuation.history?.cashFlowHistory || []) {
    if (!Number.isFinite(h?.fcf)) continue;
    const key = String(h.label || h.period).replace(/\W+/g, '_').toLowerCase();
    out.push({
      id: `fcf_reported_${key}`,
      label: `Reported free cash flow, ${h.label || h.period}`,
      value: Math.round(h.fcf),
      unit: h.currency || 'USD',
      method: 'Operating cash flow minus capital expenditure, summed over the four filed quarters',
      inputs: ['cash_flow_statement'],
      period: { label: h.label || `TTM to ${h.period}` },
      classification: 'calculated_result',
    });
  }
  const dcf = valuation.dcf?.ok ? valuation.dcf : null;
  const res = dcf?.result && !dcf.result.error ? dcf.result : null;
  const inp = dcf?.inputs || null;
  if (res) {
    add(
      'dcf_value_per_share',
      'DCF value per share (base case)',
      r2(res.perShare),
      'USD',
      'five-year FCFF discounted at WACC plus a Gordon terminal value, less net debt, per diluted share',
    );
    add(
      'dcf_wacc',
      'DCF discount rate (WACC)',
      r4(res.wacc),
      'ratio',
      'CAPM cost of equity (risk-free + beta x equity risk premium) and after-tax cost of debt, market-value weights',
    );
    add(
      'dcf_terminal_growth',
      'DCF terminal growth',
      r4(res.terminalGrowth ?? inp?.terminalGrowth),
      'ratio',
      'long-run growth after year five',
    );
    add(
      'dcf_terminal_share',
      'Terminal value share of enterprise value',
      r4(res.terminalShare),
      'ratio',
      'present value of the terminal value / enterprise value',
    );
  }
  if (inp) {
    add(
      'dcf_capex_pct_assumed',
      'DCF capex as a share of revenue, year 1 (trailing)',
      r4(inp.capexPct),
      'ratio',
      'latest reported trailing capex / revenue',
    );
    add(
      'dcf_capex_pct_terminal',
      'DCF capex as a share of revenue, year 5 and terminal',
      r4(inp.capexTerminalPct ?? inp.capexPct),
      'ratio',
      inp.capexNote || 'trailing capex / revenue, held flat',
    );
    if (inp.price > 0)
      add(
        'dcf_price_used',
        'Share price the DCF is compared with',
        r2(inp.price),
        'USD',
        `${inp.priceSource === 'stored_close' ? 'stored close' : 'live quote'} as of ${inp.priceAsOf || valuation.asOf}`,
      );
    add(
      'dcf_margin_assumed',
      'DCF operating margin (assumed)',
      r4(inp.margin),
      'ratio',
      'latest reported operating margin',
    );
    add(
      'dcf_start_growth',
      'DCF first-year revenue growth (assumed)',
      r4(inp.startGrowth),
      'ratio',
      `${inp.growthSource || 'model'} growth, fading to terminal`,
    );
    add('dcf_beta', 'Beta used in the DCF', r2(inp.beta), 'number', 'market beta');
    add(
      'dcf_risk_free',
      'Risk-free rate used in the DCF',
      r4(inp.riskFree),
      'ratio',
      '10-year Treasury yield',
    );
  }
  if (inp?.price > 0 && res?.perShare != null)
    add(
      'dcf_vs_price',
      'DCF base value versus price',
      r4(res.perShare / inp.price - 1),
      'ratio',
      'base value per share / price - 1',
    );
  /* Nov 29 repair: one authoritative model. When the 6.6 workbench ran, its scenarios,
     sensitivity grids and enterprise value are the figures on the page, so the writer and
     the methodology audit read those (before, the v2 scenarios reached the prose: bear
     $124 and bull $202 beside cards showing $107 and $230 for the same company). */
  const m66 = valuation.modelling?.dcf?.result ? valuation.modelling : null;
  if (m66) {
    const r = m66.dcf.result;
    /* The headline figures too: the 6.6 result wins where the two engines could differ. */
    const w = r.assumptions?.wacc;
    const set = (id, v) => {
      const row = out.find((x) => x.id === id);
      if (row && Number.isFinite(v)) row.value = v;
    };
    set('dcf_value_per_share', r2(r.perShare));
    set('dcf_wacc', Math.round((typeof w === 'number' ? w : w?.value) * 1e4) / 1e4);
    set('dcf_terminal_growth', r.terminal?.method === 'perpetuity' ? r.terminal.growth : NaN);
    set('dcf_terminal_share', Math.round(r.terminal?.shareOfEv * 1e4) / 1e4);
    add(
      'dcf_enterprise_value',
      'DCF enterprise value',
      r2(r.enterpriseValue),
      'USD',
      'present value of forecast FCFF plus present value of the terminal value',
    );
    add(
      'dcf_pv_terminal',
      'Present value of the terminal value',
      r2(r.terminal?.pv),
      'USD',
      'terminal value discounted to the valuation date',
    );
    add(
      'dcf_pv_forecast',
      'Present value of forecast cash flows',
      r2(r.pvForecast),
      'USD',
      'five forecast years of FCFF discounted at WACC',
    );
    for (const y of r.years || [])
      add(
        `dcf_fcff_y${y.year}`,
        `Projected FCFF, year ${y.year}`,
        r2(y.fcff),
        'USD',
        'model projection under the base assumptions',
      );
    for (const sc of m66.scenarios || []) {
      if (sc?.perShare == null) continue;
      const id = String(sc.id || '').replace(/\W/g, '');
      if (id)
        add(
          `dcf_${id}_per_share`,
          `DCF value per share, ${sc.label || id} case`,
          r2(sc.perShare),
          'USD',
          'scenario: the whole model rerun with the scenario assumptions (illustrative)',
        );
    }
    const grid = Object.values(m66.sensitivity || {})
      .flatMap((t) => (t?.cells || []).flat())
      .map((c) => (typeof c === 'number' ? c : c?.value))
      .filter((v) => Number.isFinite(v));
    if (grid.length) {
      add(
        'dcf_sensitivity_low',
        'DCF value per share, lowest in the sensitivity grids',
        r2(Math.min(...grid)),
        'USD',
        'sensitivity grids (full recalculations)',
      );
      add(
        'dcf_sensitivity_high',
        'DCF value per share, highest in the sensitivity grids',
        r2(Math.max(...grid)),
        'USD',
        'sensitivity grids (full recalculations)',
      );
    }
    return out;
  }
  for (const s of valuation.scenarios || []) {
    if (s?.error || s?.perShare == null) continue;
    const id = String(s.id || '').replace(/\W/g, '');
    if (id)
      add(
        `dcf_${id}_per_share`,
        `DCF value per share, ${s.label || id} case`,
        r2(s.perShare),
        'USD',
        `scenario: WACC ${s.assumptions?.waccPct}%, margin ${s.assumptions?.marginPct}%, first-year growth ${s.assumptions?.startGrowthPct}%`,
      );
  }
  for (const c of valuation.sensitivity?.capex || []) {
    if (c?.perShare == null) continue;
    const id = String(c.label || '')
      .toLowerCase()
      .replace(/[^a-z]+/g, '_')
      .replace(/^_|_$/g, '');
    add(
      `dcf_capex_${id}_per_share`,
      `DCF value per share with terminal capex at ${c.terminalCapexPct}% of revenue (${c.label})`,
      r2(c.perShare),
      'USD',
      'capex sensitivity: terminal capex intensity varied, every other input held',
    );
  }
  const cells = (valuation.sensitivity?.waccGrowth?.cells || [])
    .flat()
    .filter((v) => Number.isFinite(v));
  if (cells.length) {
    add(
      'dcf_sensitivity_low',
      'DCF value per share, lowest in the WACC x terminal growth grid',
      r2(Math.min(...cells)),
      'USD',
      'sensitivity grid',
    );
    add(
      'dcf_sensitivity_high',
      'DCF value per share, highest in the WACC x terminal growth grid',
      r2(Math.max(...cells)),
      'USD',
      'sensitivity grid',
    );
  }
  return out;
}
