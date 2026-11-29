/**
 * Sonar 6.6 financial modelling: deterministic regression tests (no network, no model calls).
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-6.mjs
 *
 * Expected numbers come from tests/fixtures/sonar-6-6/reference.json, produced by the
 * independent Python reference (scripts/sonar-6-6-reference.py), never from the code under
 * test. Letters A to AO follow the 6.6 brief's regression list.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const F = await import('@/lib/sonar/finmodel');
const V = await import('@/lib/sonar/valuation/model');
const REF = JSON.parse(fs.readFileSync('tests/fixtures/sonar-6-6/reference.json', 'utf8')).cases;

const close = (a, b, tol = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`);

/** A spec from a reference case input. */
function specOf(c, extra = {}) {
  return {
    entity: { ticker: 'TEST' },
    currency: 'USD',
    valuationDate: '2026-11-29',
    baseline: { revenue: { value: c.revenue, currency: 'USD' }, period: { label: 'FY2026' } },
    horizon: c.horizon,
    assumptions: {
      growth: c.growth,
      ebitMargin: c.margin,
      taxRate: c.tax,
      daPct: c.da,
      capexPct: c.capex,
      nwcPct: c.nwc,
      wacc: c.wacc,
      terminal: c.terminal,
      midYear: Boolean(c.mid_year),
    },
    bridge: { cash: { value: c.cash }, debt: { value: c.debt }, minority: { value: c.minority } },
    shares: { diluted: c.shares, asOf: '2026-09-30', basis: 'diluted' },
    ...extra,
  };
}

/* ── Financial statements (A to H) ──────────────────────────────────── */

test('A. annual revenue growth on comparable periods; a non-positive base is not meaningful', () => {
  close(F.growth(1100, 1000).value, 0.1);
  assert.equal(F.growth(1100, 0).value, null);
  assert.equal(F.growth(null, 1000).value, null);
});

const q = (fy, fq, start, end, value) => ({ fiscalYear: fy, fiscalQuarter: fq, periodStart: start, periodEnd: end, value });

test('B. TTM from four valid consecutive quarters', () => {
  const r = F.ttm([
    { periodEnd: '2025-12-31', value: 10 },
    { periodEnd: '2026-03-31', value: 11 },
    { periodEnd: '2026-06-30', value: 12 },
    { periodEnd: '2026-09-30', value: 13 },
  ]);
  assert.equal(r.value, 46);
  assert.equal(r.periodEnd, '2026-09-30');
});

test('C. missing Q4 reconstructed from the annual figure minus nine-month YTD (never annual + quarters)', () => {
  const facts = [
    q(2025, 'Q1', '2024-10-01', '2024-12-31', 100),
    q(2025, 'Q2', '2024-10-01', '2025-03-31', 210), // H1 YTD
    q(2025, 'Q3', '2024-10-01', '2025-06-30', 330), // 9M YTD
    q(2025, 'FY', '2024-10-01', '2025-09-30', 460), // fiscal year
  ];
  const qs = F.reconstructQuarters(facts);
  assert.deepEqual(qs.map((x) => x.value), [100, 110, 120, 130]);
  assert.equal(qs[3].derivation, 'fiscal year minus nine-month year-to-date');
  assert.equal(F.ttm(qs).value, 460);
});

test('D. an incomplete TTM stays unavailable', () => {
  const r = F.ttm([
    { periodEnd: '2026-03-31', value: 11 },
    { periodEnd: '2026-06-30', value: 12 },
    { periodEnd: '2026-09-30', value: 13 },
  ]);
  assert.equal(r.value, null);
  const gap = F.ttm([
    { periodEnd: '2025-09-30', value: 10 },
    { periodEnd: '2026-03-31', value: 11 },
    { periodEnd: '2026-06-30', value: 12 },
    { periodEnd: '2026-09-30', value: 13 },
  ]);
  assert.equal(gap.value, null);
  assert.match(gap.reason, /not consecutive/);
});

test('E. different fiscal year ends are labelled, and staggered periods are flagged', () => {
  const a = F.alignPeriods([
    { ticker: 'MSFT', fiscalYearEnd: '06-30', ttm: { periodEnd: '2026-09-30' } },
    { ticker: 'AAPL', fiscalYearEnd: '09-30', ttm: { periodEnd: '2026-09-27' } },
  ]);
  assert.equal(a.aligned, true);
  assert.equal(a.periods[0].fiscalYearEnd, '06-30');
  const b = F.alignPeriods([
    { ticker: 'X', ttm: { periodEnd: '2026-09-30' } },
    { ticker: 'Y', ttm: { periodEnd: '2026-03-31' } },
  ]);
  assert.equal(b.aligned, false);
});

test('F. a second CIK without verified succession is withheld as an entity conflict', () => {
  const m = F.mergeSuccession(
    { '0001': [{ periodEnd: '2026-06-30', value: 5 }], '0002': [{ periodEnd: '2026-06-30', value: 9 }] },
    [],
    { currentCik: '0001' },
  );
  assert.equal(m.observations.length, 1);
  assert.equal(m.withheld[0].cik, '0002');
  assert.equal(m.withheld[0].code, 'entity_conflict');
});

test('G. verified predecessor history merges at the effective date; the successor wins overlaps', () => {
  const m = F.mergeSuccession(
    {
      NEW: [{ periodEnd: '2024-12-31', value: 30 }, { periodEnd: '2025-12-31', value: 33 }],
      OLD: [{ periodEnd: '2022-12-31', value: 25 }, { periodEnd: '2023-12-31', value: 27 }, { periodEnd: '2024-12-31', value: 99 }],
    },
    [{ predecessorCik: 'OLD', successorCik: 'NEW', effectiveDate: '2024-06-01', verified: true }],
    { currentCik: 'NEW' },
  );
  assert.deepEqual(m.observations.map((o) => o.value), [25, 27, 30, 33]);
  assert.equal(m.discontinuities.length, 1);
  const unverified = F.mergeSuccession({ NEW: [], OLD: [{ periodEnd: '2023-12-31', value: 1 }] }, [{ predecessorCik: 'OLD', successorCik: 'NEW', effectiveDate: '2024-06-01', verified: false }], { currentCik: 'NEW' });
  assert.equal(unverified.observations.length, 0);
});

test('H. capex sign convention: reported outflows become positive; odd signs are flagged, not flipped', () => {
  assert.deepEqual(F.normalizeSign('capex', -50), { value: 50, flag: null });
  assert.deepEqual(F.normalizeSign('capex', 50), { value: 50, flag: 'reported_positive_outflow' });
  const facts = F.canonicalFromFmp({ cashflow: [{ date: '2026-09-30', capitalExpenditure: -12, reportedCurrency: 'USD' }] });
  const capex = facts.find((f) => f.concept === 'capex');
  assert.equal(capex.value, 12);
  assert.equal(capex.currency, 'USD');
  assert.equal(capex.sourceConcept, 'capitalExpenditure');
  assert.equal(facts.some((f) => f.concept === 'revenue'), false, 'missing concepts stay missing');
});

/* ── DCF (I to R) ───────────────────────────────────────────────────── */

test('I. standard and reference DCFs match the independent calculations', () => {
  for (const key of ['simple', 'changing_margin', 'high_capex', 'working_capital_intensive', 'exit_multiple', 'mid_year']) {
    const c = REF[key];
    const r = F.runDcf(specOf(c.input));
    c.expected.fcff.forEach((v, k) => close(r.years[k].fcff, v));
    close(r.pvForecast, c.expected.pv_forecast);
    close(r.terminal.value, c.expected.terminal_value);
    close(r.terminal.pv, c.expected.pv_terminal);
    close(r.enterpriseValue, c.expected.ev);
    if (c.expected.ev > 0) {
      close(r.equity, c.expected.equity);
      close(r.perShare, c.expected.per_share);
      close(r.terminal.shareOfEv, c.expected.terminal_share);
    } else {
      /* The reference keeps arithmetic going; the engine reports no equity on a negative EV. */
      assert.equal(r.equity, null, `${key}: no equity value on a non-positive EV`);
      assert.equal(r.status, 'partial');
    }
  }
});

const BASE = specOf(REF.simple.input);
const ps = (s) => F.runDcf(s).perShare;

test('J. a higher WACC lowers value', () => {
  assert.ok(ps(F.withAssumptions(BASE, { wacc: 0.1 })) < ps(BASE));
});

test('K. higher perpetual growth raises the terminal value', () => {
  const a = F.runDcf(BASE).terminal.value;
  const b = F.runDcf(F.withAssumptions(BASE, { terminal: { growth: 0.03 } })).terminal.value;
  assert.ok(b > a);
});

test('L. WACC at or below terminal growth is rejected', () => {
  const r = F.runDcf(F.withAssumptions(BASE, { wacc: 0.025 }));
  assert.equal(r.status, 'invalid_assumptions');
  assert.equal(r.enterpriseValue, null);
  assert.equal(r.perShare, null);
});

test('M. higher capex lowers free cash flow, all else equal', () => {
  const a = F.runDcf(BASE).years[0].fcff;
  const b = F.runDcf(F.withAssumptions(BASE, { capexPct: 0.1 })).years[0].fcff;
  close(a - b, 1100 * 0.04);
});

test('N. a higher operating margin raises free cash flow', () => {
  const a = F.runDcf(BASE).years[0].fcff;
  const b = F.runDcf(F.withAssumptions(BASE, { ebitMargin: 0.25 })).years[0].fcff;
  close(b - a, 1100 * 0.05 * (1 - 0.21));
});

test('O. missing debt withholds the equity bridge but keeps the enterprise value', () => {
  const r = F.runDcf({ ...BASE, bridge: { cash: { value: 200 } } });
  assert.ok(r.enterpriseValue > 0);
  assert.equal(r.equity, null);
  assert.equal(r.perShare, null);
  assert.match(r.bridge.withheld[0].detail, /Debt/);
});

test('P. an incompatible share basis withholds the per-share value', () => {
  const r = F.runDcf({ ...BASE, shares: { diluted: 100, basis: 'basic' } });
  assert.ok(r.equity != null);
  assert.equal(r.perShare, null);
});

test('Q. a currency mismatch is rejected', () => {
  const r = F.runDcf({ ...BASE, baseline: { revenue: { value: 1000, currency: 'EUR' } } });
  assert.equal(r.status, 'invalid_assumptions');
  const w = F.computeWacc({ currency: 'TWD', riskFree: { value: 0.04, currency: 'USD' }, beta: { value: 1 }, erp: { value: 0.05 } });
  assert.equal(w.wacc, null);
  const noCcy = F.runDcf({ ...BASE, currency: null });
  assert.equal(noCcy.status, 'missing_critical_input');
});

test('R. negative free cash flow is disclosed; a non-positive EV reports no equity value', () => {
  const r = F.runDcf(F.withAssumptions(BASE, { capexPct: [0.4, 0.3, 0.1, 0.06, 0.06] }));
  assert.ok(r.issues.some((i) => i.code === 'negative_or_unstable_fcff'));
  const deep = F.runDcf(F.withAssumptions(BASE, { ebitMargin: -0.3 }));
  assert.equal(deep.perShare, null);
  assert.equal(deep.equity, null);
});

/* ── Scenarios and sensitivity (S to X) ─────────────────────────────── */

test('S. bull, base and bear recompute the underlying cash flows', () => {
  const s = F.runScenarios(BASE);
  close(s.find((x) => x.id === 'bear').perShare, REF.scenarios.bear);
  close(s.find((x) => x.id === 'base').perShare, REF.scenarios.base);
  close(s.find((x) => x.id === 'bull').perShare, REF.scenarios.bull);
  assert.notDeepEqual(s[0].fcff, s[1].fcff);
});

test('T. a scenario keeps the assumptions it does not change', () => {
  const spec = F.scenarioSpec(BASE, { ebitMargin: 0.02 });
  assert.deepEqual(spec.assumptions.daPct, BASE.assumptions.daPct);
  assert.equal(spec.assumptions.wacc, BASE.assumptions.wacc);
  assert.deepEqual(spec.assumptions.growth, BASE.assumptions.growth);
});

test('U. every sensitivity cell matches the independent calculation; the base cell equals the baseline', () => {
  const t = F.standardSensitivities(BASE).waccTerminalGrowth;
  const R = REF.sensitivity_wacc_g;
  t.cells.forEach((row, i) => row.forEach((cell, j) => close(cell.value, R.cells[i][j])));
  const base = t.cells.flat().find((c) => c.base);
  close(base.value, ps(BASE));
});

test('V. Microsoft-style elevated capex materially changes the valuation, for the capex reason', () => {
  /* A fixture shaped like the Nov 28 MSFT case: capex ~39% of revenue against 12% D&A,
     fading to a history median of ~16% versus held flat. Illustrative, not management guidance. */
  const msft = {
    ...BASE,
    baseline: { revenue: { value: 281.7e9, currency: 'USD' } },
    assumptions: {
      growth: F.fade(0.15, 0.025, 5),
      ebitMargin: 0.455,
      taxRate: 0.18,
      daPct: 0.12,
      capexPct: F.fade(0.39, 0.16, 5),
      nwcPct: 0.02,
      wacc: 0.088,
      terminal: { method: 'perpetuity', growth: 0.025 },
    },
    bridge: { cash: { value: 94e9 }, debt: { value: 60e9 } },
    shares: { diluted: 7.47e9, basis: 'diluted' },
  };
  const held = F.withAssumptions(msft, { capexPct: 0.39 });
  const a = F.runDcf(msft).perShare;
  const b = F.runDcf(held).perShare;
  assert.ok(a > b * 1.3, 'flat elevated capex should cut the value by a large margin');
  const attr = F.attributeChange(msft, held);
  assert.equal(attr.steps.length, 1);
  assert.equal(attr.steps[0].key, 'capexPct');
  close(attr.steps[0].contribution, b - a, 1e-9);
});

test('W. terminal value contribution is reported correctly', () => {
  const r = F.runDcf(BASE);
  close(r.terminal.shareOfEv, r.terminal.pv / r.enterpriseValue);
  const dom = F.runDcf(F.withAssumptions(BASE, { wacc: 0.06, terminal: { growth: 0.045 } }));
  assert.ok(dom.issues.some((i) => i.code === 'terminal_value_dominant'));
  assert.ok(dom.enterpriseValue > 0, 'a dominant terminal value is surfaced, not invalidated');
});

test('X. the driver bridge sums to the total and reports interactions', () => {
  const bull = F.scenarioSpec(BASE, F.DEFAULT_SCENARIOS[2].changes);
  const a = F.attributeChange(BASE, bull);
  close(a.steps.reduce((s, x) => s + x.contribution, 0), a.total);
  close(a.residual, 0, 1e-9);
  assert.ok(a.maxInteraction > 0, 'growth and margin interact, and the method says so');
  assert.match(a.method, /reverse-order/);
});

/* ── Comparables (Y to AE) ──────────────────────────────────────────── */

const C = REF.comps;
const peerRows = C.peers.map((p) => ({ ...p, period: { basis: 'ttm' }, currency: 'USD' }));
const subject = { ticker: 'SUBJ', currency: 'USD', period: { basis: 'ttm' }, ev: 1100, marketCap: 1000, cash: 150, debt: 250, revenue: 380, ebitda: 100, netIncome: 45, sharesDiluted: 50 };

test('Y. EV/Revenue', () => {
  for (const p of peerRows) close(F.computeMultiple(p, 'ev_revenue').value, C.ev_revenue[p.ticker]);
  const cmp = F.compareValuation(subject, peerRows, { multiples: ['ev_revenue'] });
  close(cmp.table[0].stats.median, C.ev_revenue_median);
});

test('Z. EV/EBITDA', () => {
  const cmp = F.compareValuation(subject, peerRows, { multiples: ['ev_ebitda'] });
  close(cmp.table[0].stats.median, C.ev_ebitda_median);
  const imp = cmp.table[0].implied;
  close(imp.enterpriseValue, C.ev_ebitda_median * 100);
  close(imp.equity, C.ev_ebitda_median * 100 + 150 - 250);
});

test('AA. negative EBITDA is not meaningful and excluded from statistics', () => {
  const m = F.computeMultiple(peerRows[3], 'ev_ebitda');
  assert.equal(m.status, 'nm');
  assert.equal(m.value, null);
  const cmp = F.compareValuation(subject, peerRows, { multiples: ['ev_ebitda'] });
  assert.equal(cmp.table[0].stats.n, 3);
});

test('AB. peers on a different period basis are excluded with a reason', () => {
  const mixed = [...peerRows, { ticker: 'FWD', period: { basis: 'fwd' }, currency: 'USD', ev: 100, revenue: 10 }];
  const cmp = F.compareValuation(subject, mixed, { multiples: ['ev_revenue'] });
  assert.equal(cmp.excluded[0].ticker, 'FWD');
  assert.match(cmp.excluded[0].reason, /Period basis/);
});

test('AC. outlier handling is documented', () => {
  const vals = [10, 11, 12, 13, 60].map((v, i) => ({ ticker: `P${i}`, value: v }));
  const s = F.peerStats(vals);
  assert.deepEqual(s.outliers, ['P4']);
  assert.equal(s.median, 12);
  close(s.mean, 11.5);
  assert.match(F.compareValuation(subject, peerRows).outlierPolicy, /interquartile/);
});

test('AD. peer selection reports explicit coverage and reasons', () => {
  const sel = F.selectPeers(
    { ticker: 'S', industry: 'Software', currency: 'USD', marketCap: 100 },
    [
      { ticker: 'A', industry: 'Software', currency: 'USD', marketCap: 90 },
      { ticker: 'B', industry: 'Banks', currency: 'USD', marketCap: 5000 },
      { ticker: 'C', industry: 'Software', currency: 'EUR', marketCap: 80 },
      { ticker: 'D', industry: 'Software', currency: 'USD' },
    ],
  );
  assert.deepEqual(sel.coverage.selected, ['A']);
  assert.ok(sel.selected[0].reasons.includes('Same industry (Software)'));
  assert.equal(sel.coverage.considered.length, 4);
  assert.ok(sel.coverage.excluded.some((e) => e.ticker === 'C'));
  assert.ok(sel.coverage.missingData.some((e) => e.ticker === 'D'));
  assert.match(sel.coverage.universe, /not an exhaustive/);
});

test('AE. wrong enterprise/equity numerator pairings are rejected', () => {
  assert.equal(F.validateMultipleDef({ numerator: 'ev', denominator: 'netIncome' }).ok, false);
  assert.equal(F.validateMultipleDef({ numerator: 'marketCap', denominator: 'ebitda' }).ok, false);
  assert.equal(F.validateMultipleDef(F.MULTIPLES.ev_ebitda).ok, true);
  assert.equal(F.validateMultipleDef(F.MULTIPLES.pe).ok, true);
});

/* ── Integration (AF to AO) ─────────────────────────────────────────── */

test('AF. the planner routes a DCF request to the deterministic operations it needs', () => {
  const p = F.planModelling('Build a DCF valuation for Microsoft.');
  assert.ok(p.ops.includes('build_dcf'));
  assert.equal(p.ops.includes('select_peers'), false, 'not every model for every question');
  const s = F.planModelling("How sensitive is NVIDIA's valuation to future operating margins?");
  assert.ok(s.ops.includes('sensitivity'));
  const c = F.planModelling("Compare Alphabet's valuation against its closest public peers.");
  assert.ok(c.ops.includes('select_peers'));
  const b = F.planModelling("Estimate NVIDIA's fair value under bull, base and bear scenarios.");
  assert.ok(b.ops.includes('scenarios'));
});

test('AG. a follow-up WACC change keeps every other assumption and the facts', () => {
  const parsed = F.parseAssumptionChanges('Recalculate the model using a 10% WACC.');
  assert.deepEqual(parsed.recognized, ['wacc']);
  const { spec } = F.applyAssumptionChanges(BASE, parsed);
  assert.equal(F.valueOf(spec.assumptions.wacc), 0.1);
  assert.equal(spec.assumptions.wacc.source, 'user_provided');
  assert.deepEqual(spec.assumptions.growth, BASE.assumptions.growth);
  assert.deepEqual(spec.baseline, BASE.baseline);
  const d = F.diffSnapshots(F.snapshot(BASE), F.snapshot(spec));
  assert.deepEqual(d.changedAssumptions, ['wacc']);
  assert.deepEqual(d.changedFacts, []);
  const tg = F.applyAssumptionChanges(BASE, F.parseAssumptionChanges('Keep everything else the same, but reduce terminal growth to 2%.'));
  assert.equal(tg.spec.assumptions.terminal.growth, 0.02);
  const cap = F.applyAssumptionChanges({ ...BASE, assumptions: { ...BASE.assumptions, capexPct: [0.3, 0.25, 0.2, 0.15, 0.1] } }, F.parseAssumptionChanges('What happens if data center capex stays elevated for five years?'));
  assert.deepEqual(F.valueOf(cap.spec.assumptions.capexPct), [0.3, 0.3, 0.3, 0.3, 0.3]);
  assert.equal(F.parseAssumptionChanges('Tell me about the CEO').unrecognized, true);
});

test('AH. missing source facts are not fabricated', () => {
  const r = F.runDcf({ ...BASE, baseline: { revenue: { value: null } } });
  assert.equal(r.enterpriseValue, null);
  const m = F.computeMetrics({ revenue: 100 }, {});
  assert.equal(m.operatingMargin.value, null);
  assert.equal(m.roic.value, null);
  assert.ok(m.operatingMargin.reason);
  const w = F.computeWacc({ currency: 'USD', beta: { value: 1.1 }, erp: { value: 0.05 } });
  assert.equal(w.wacc, null);
  assert.deepEqual(w.missing, ['risk-free rate']);
});

test('AI. bank and insurer valuations are withheld from the operating DCF', () => {
  const bank = F.modelApplicability({ sector: 'Financial Services', industry: 'Banks - Diversified', revenue: 1e9, operatingIncome: 2e8 });
  assert.equal(bank.type, 'bank');
  assert.equal(bank.models.fcff_dcf.supported, false);
  assert.match(bank.models.fcff_dcf.reason, /Unsupported for this business type/);
  assert.equal(bank.models.ddm.status, 'not_implemented');
  assert.equal(F.modelApplicability({ industry: 'Insurance - Life' }).models.comps_ev.supported, false);
  assert.equal(F.modelApplicability({ industry: 'Software - Infrastructure', revenue: 1, operatingIncome: 1 }).models.fcff_dcf.supported, true);
});

test('AJ. lineage separates reported facts, assumptions and model outputs', () => {
  const r = F.runDcf(BASE);
  const lin = F.forecastLineage({ ...BASE, baseline: { ...BASE.baseline, revenue: { value: 1000, kind: 'reported_fact', source: '10-K FY2026' } } }, r);
  assert.equal(lin[0].kind, 'reported_fact');
  assert.equal(lin[1].kind, 'model_output');
  assert.match(lin[1].derivation, /not company guidance/);
});

test('AK. the renderer shows model status, warnings and withheld outputs', () => {
  const src = fs.readFileSync('src/components/sonar/valuation/ModellingWorkbench.jsx', 'utf8');
  assert.ok(src.includes('STATUS_LABEL'));
  assert.ok(src.includes('issues'));
  assert.ok(src.includes('withheld'));
});

test('AL. organization access rules are untouched by 6.6', () => {
  const engine = fs.readFileSync('src/lib/sonar/engine/engine.js', 'utf8');
  assert.ok(engine.includes('scope.orgId'), 'org scope still flows through the engine');
  for (const f of fs.readdirSync('src/lib/sonar/finmodel')) {
    const s = fs.readFileSync(`src/lib/sonar/finmodel/${f}`, 'utf8');
    assert.equal(/supabase|getAdminClient|from\(['"]org_/i.test(s), false, `${f} touches the database`);
  }
});

test('AM. contract obligations never become government revenue in a forecast', () => {
  for (const f of fs.readdirSync('src/lib/sonar/finmodel')) {
    const s = fs.readFileSync(`src/lib/sonar/finmodel/${f}`, 'utf8');
    assert.equal(/usaspending|obligation|contract_awards/i.test(s), false, f);
  }
});

test('AN. an unverified price basis withholds the upside, not the DCF', () => {
  const stale = F.runDcf({ ...BASE, market: { price: 20, asOf: '2026-10-01', currency: 'USD', source: 'quote' } });
  assert.ok(stale.perShare != null);
  assert.equal(stale.market.upside, null);
  assert.equal(stale.status, 'price_basis_unverified');
  const fx = F.runDcf({ ...BASE, market: { price: 20, asOf: '2026-11-28', currency: 'TWD', source: 'quote' } });
  assert.equal(fx.market.upside, null);
  const ok = F.runDcf({ ...BASE, market: { price: 20, asOf: '2026-11-28', currency: 'USD', source: 'quote', adjustment: 'current' } });
  close(ok.market.upside, ok.perShare / 20 - 1);
});

test('AO. deterministic recalculation makes zero model calls and reproduces from its snapshot', () => {
  const origFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => {
    calls += 1;
    throw new Error('no network in a recalculation');
  };
  try {
    const snap = F.snapshot(BASE);
    const r1 = F.recalculate(snap.spec, { assumptions: { wacc: 0.1 } });
    const r2 = F.recalculate(snap.spec, { assumptions: { wacc: 0.1 } });
    assert.equal(r1.snapshot.id, r2.snapshot.id);
    assert.equal(r1.result.perShare, r2.result.perShare);
    assert.equal(F.snapshot(BASE).id, snap.id);
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.equal(calls, 0);
  for (const f of fs.readdirSync('src/lib/sonar/finmodel')) {
    const s = fs.readFileSync(`src/lib/sonar/finmodel/${f}`, 'utf8');
    assert.equal(/anthropic|fetch\(|callModel|\/api\//i.test(s), false, `${f} reaches out`);
  }
});

/* ── Invariants and v2 consistency ─────────────────────────────────── */

test('invariants: no non-finite numbers in any output; EV and equity reconcile through the bridge', () => {
  const r = F.runDcf(BASE);
  assert.deepEqual(F.findNonFinite(r), []);
  const bridge = r.bridge.components.reduce((s, c) => s + c.sign * c.value, 0);
  close(r.equity, r.enterpriseValue + bridge);
  assert.deepEqual(F.findNonFinite(F.standardSensitivities(BASE)), []);
});

test('the 6.6 base spec reproduces the valuation-model-v2 DCF on the same inputs', () => {
  const i = {
    revenue: 245e9, margin: 0.44, taxRate: 0.18, taxSource: 'reported', daPct: 0.11, capexPct: 0.25,
    capexTerminalPct: 0.16, capexSource: 'reported', capexNote: 'x', wcPct: 0.02, startGrowth: 0.14,
    growthSource: 'market', terminalGrowth: 0.025, beta: 0.9, riskFree: 0.043, erp: 0.05,
    costOfDebt: 0.035, debt: 60e9, cash: 80e9, minority: 0, shares: 7.45e9, marketCap: 3.1e12, price: 420,
  };
  const v2 = V.runDcf(i);
  const { spec } = F.specFromValuationInputs(i, { currency: 'USD', ticker: 'MSFT', valuationDate: '2026-11-29', treasuryDate: '2026-11-27' });
  const v6 = F.runDcf(spec);
  close(v6.enterpriseValue, v2.enterpriseValue, 1e-9);
  close(v6.perShare, v2.perShare, 1e-9);
});

test('a bank goes through buildValuationModel without a DCF, with the reason stated', () => {
  const hist = { asOf: '2026-11-29', lookbackYears: 5, metrics: [], coverage: {}, ttm: { revenue: 1e10, operatingIncome: 3e9, da: 1e8, capex: 1e8 }, current: { sharesDiluted: 1e9, debt: 1e10, cash: 1e9, marketCap: 1e11 }, growth: {}, capexHistory: [] };
  const m = V.buildValuationModel({ history: hist, market: { beta: 1, riskFree: 0.04 }, subject: { industry: 'Banks - Regional' }, meta: { currency: 'USD', industry: 'Banks - Regional', ticker: 'BNK' } });
  assert.equal(m.dcf.ok, false);
  assert.match(m.dcf.unsupported, /Unsupported for this business type/);
  assert.equal(m.modelling.dcf.status, 'unsupported_business_type');
});

/* ── Post-implementation QA (Nov 29): regression tests for the verified gaps ───── */

const V2I = {
  revenue: 245e9, margin: 0.44, taxRate: 0.18, taxSource: 'reported', daPct: 0.11, capexPct: 0.25,
  capexTerminalPct: 0.16, capexSource: 'reported', capexNote: 'x', wcPct: 0.02, startGrowth: 0.14,
  growthSource: 'market', terminalGrowth: 0.025, beta: 0.9, riskFree: 0.043, erp: 0.05,
  costOfDebt: 0.035, debt: 60e9, cash: 80e9, minority: null, shares: 7.45e9, marketCap: 3.1e12, price: 420,
  priceAsOf: '2026-11-27', priceSource: 'stored_close',
};
const META = { currency: 'USD', priceCurrency: 'USD', ticker: 'MSFT', valuationDate: '2026-11-29', treasuryDate: '2026-11-27', sharesAsOf: '2026-09-30', marketCapAsOf: '2026-11-27', industry: 'Software - Infrastructure', sector: 'Technology' };
const deepFreeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
};

test('QA1. the equity-only WACC fallback names the missing capital structure; reported zero debt is not a fallback', () => {
  const core = { currency: 'USD', riskFree: { value: 0.04, currency: 'USD' }, beta: { value: 1.1 }, erp: { value: 0.05, source: 'documented_default' } };
  const unknown = F.computeWacc({ ...core, equityValue: { value: 1e12 }, costOfDebt: { value: 0.04 }, taxRate: 0.21 });
  assert.equal(unknown.method, 'cost_of_equity_only');
  assert.equal(unknown.weights, 'equity_only');
  const iss = unknown.issues.find((i) => i.code === 'incomplete_capital_structure');
  assert.ok(iss, 'missing debt is disclosed as an incomplete capital structure');
  assert.match(iss.detail, /debt is not reported/);
  assert.match(iss.detail, /not a full WACC/);
  const noKd = F.computeWacc({ ...core, equityValue: { value: 1e12 }, debtValue: { value: 5e10 }, taxRate: 0.21 });
  assert.match(noKd.issues[0].detail, /no cost of debt/);
  const zero = F.computeWacc({ ...core, equityValue: { value: 1e12 }, debtValue: { value: 0 } });
  assert.equal(zero.weights, 'all_equity_reported');
  assert.equal(zero.issues.length, 0);
  const { spec } = F.specFromValuationInputs({ ...V2I, debt: null }, META);
  assert.match(spec.assumptions.wacc.note, /not a full WACC/);
  const m = F.buildModelling({ inputs: { ...V2I, debt: null }, meta: META, question: 'Build a DCF' });
  assert.ok(m.issues.some((i) => i.code === 'incomplete_capital_structure'), 'surfaced on the modelling output');
  assert.equal(m.dcf.result.equity, null, 'and the equity bridge is withheld');
});

test('QA2. the 5% equity risk premium is always identified as a modelling assumption', () => {
  const { wacc, spec } = F.specFromValuationInputs(V2I, META);
  assert.equal(wacc.components.erp.source, 'documented_default');
  assert.equal(wacc.components.erp.assumption, true);
  assert.match(wacc.components.erp.note, /modelling assumption/);
  assert.match(spec.assumptions.wacc.note, /5% equity risk premium, a modelling assumption/);
  const src = fs.readFileSync('src/components/sonar/valuation/ModellingWorkbench.jsx', 'utf8');
  assert.ok(src.includes('Equity risk premium (inside the WACC)') && src.includes('Modelling assumption'));
});

test('QA3. bull and bear increments are labelled illustrative; the base is not', () => {
  const s = F.runScenarios(BASE);
  assert.equal(s.find((x) => x.id === 'base').illustrative, false);
  for (const id of ['bear', 'bull']) {
    const x = s.find((y) => y.id === id);
    assert.equal(x.illustrative, true);
    assert.equal(x.source, 'illustrative_scenario');
    assert.match(x.description, /^Illustrative:/);
  }
});

test('QA4. an undated quote is never dated "today"', async () => {
  const H = await import('@/lib/sonar/valuation/history');
  assert.equal(H.quoteAsOf({ price: 10 }), null);
  assert.equal(H.quoteAsOf({ price: 10, asOf: '2026-11-27T20:00:00Z' }), '2026-11-27');
  assert.equal(H.quoteAsOf({ price: 10, timestamp: 1795800000 }), new Date(1795800000 * 1000).toISOString().slice(0, 10));
  const src = fs.readFileSync('src/lib/sonar/valuation/history.js', 'utf8');
  assert.equal(/priceAsOf:[^\n]*iso\(now\)/.test(src), false);
  const r = F.runDcf({ ...BASE, market: { price: 20, asOf: null, currency: 'USD', source: 'quote' } });
  assert.equal(r.market.upside, null);
  assert.ok(r.market.reasons.some((x) => /no as-of date/.test(x)));
});

test('QA5. market capitalization, price and peer market values must have compatible dates', () => {
  const far = F.observationDates({ marketCap: 1, priceAsOf: '2026-11-27' }, { marketCapAsOf: '2026-10-01' });
  assert.match(far.issues[0].detail, /57 days apart/);
  const undated = F.observationDates({ marketCap: 1, priceAsOf: '2026-11-27' }, {});
  assert.match(undated.issues[0].detail, /no observation date/);
  assert.equal(F.observationDates({ marketCap: 1, priceAsOf: '2026-11-27' }, { marketCapAsOf: '2026-11-26' }).issues.length, 0);
  const subj = { ...subject, priceAsOf: '2026-11-27' };
  const rows = peerRows.map((p, k) => ({ ...p, priceAsOf: k === 0 ? '2026-09-01' : '2026-11-27' }));
  const cmp = F.compareValuation(subj, rows, { multiples: ['ev_revenue'] });
  assert.ok(cmp.excluded.some((e) => e.ticker === rows[0].ticker && /days apart/.test(e.reason)));
  const cmp2 = F.compareValuation(subj, peerRows, { multiples: ['ev_revenue'] });
  assert.ok(cmp2.issues.some((i) => i.code === 'incompatible_observation_dates'));
});

test('QA6. invalid denominators and a negative implied equity never produce a value', () => {
  assert.equal(F.computeMultiple({ marketCap: 100, netIncome: -5 }, 'pe').status, 'nm');
  assert.equal(F.computeMultiple({ marketCap: 100, netIncome: 0 }, 'pe').status, 'nm');
  assert.equal(F.computeMultiple({ ev: 100, revenue: 0 }, 'ev_revenue').status, 'nm');
  const levered = { ...subject, debt: 5000 };
  const cmp = F.compareValuation(levered, peerRows, { multiples: ['ev_ebitda'] });
  assert.equal(cmp.table[0].implied.equity, null);
  assert.equal(cmp.table[0].implied.perShare, null);
  assert.match(cmp.table[0].implied.note, /does not cover net debt/);
  const m = F.computeMetrics({ revenue: 0, operatingIncome: 5 }, {});
  assert.equal(m.operatingMargin.value, null);
});

test('QA7. peer-selection reasons only compare like-for-like characteristics', () => {
  const subj = { ticker: 'S', industry: 'Software', currency: 'USD', marketCap: 100, revenueGrowth: 0.12, revenueGrowthBasis: 'ttm_yoy', operatingMargin: 0.3 };
  const sel = F.selectPeers(subj, [
    { ticker: 'A', industry: 'Software', currency: 'USD', marketCap: 90, revenueGrowth: 0.1, revenueGrowthBasis: 'fiscal_year', operatingMargin: 0.28 },
    { ticker: 'B', industry: 'Software', currency: 'USD', marketCap: 90, revenueGrowth: 0.1, revenueGrowthBasis: 'ttm_yoy' },
  ]);
  const a = sel.selected.find((p) => p.ticker === 'A');
  const b = sel.selected.find((p) => p.ticker === 'B');
  assert.equal(a.reasons.some((r) => /growth/.test(r)), false, 'different growth bases are not compared');
  assert.ok(a.reasons.includes('Trailing operating margin within 10 points'));
  assert.ok(b.reasons.includes('Trailing revenue growth within 10 points'));
  assert.equal(b.reasons.some((r) => /margin/.test(r)), false, 'a reason needs the field on both companies');
  const src = fs.readFileSync('src/lib/sonar/valuation/fetch.js', 'utf8');
  assert.ok(src.includes("revenueGrowthBasis: revYoy != null ? 'ttm_yoy' : null"));
});

test('QA8. every sensitivity cell equals an independent full recalculation', () => {
  const t = F.standardSensitivities(BASE);
  const gm = t.growthMargin;
  gm.row.values.forEach((dg, i) =>
    gm.col.values.forEach((dm, j) => {
      const spec = F.withAssumptions(BASE, {
        growth: F.perYear(BASE.assumptions.growth, 5).map((v) => v + dg),
        ebitMargin: F.perYear(BASE.assumptions.ebitMargin, 5).map((v) => v + dm),
      });
      close(gm.cells[i][j].value, F.runDcf(spec).perShare);
    }),
  );
  const cm = t.capexMargin;
  cm.cells.flat().forEach((c) => assert.ok(c.value != null || c.reason));
});

test('QA9. missing inputs are never zero; interactive changes never mutate the reported facts', () => {
  const frozen = deepFreeze(JSON.parse(JSON.stringify(BASE)));
  const before = JSON.stringify(frozen);
  F.runDcf(frozen);
  F.runScenarios(frozen);
  F.standardSensitivities(frozen);
  F.recalculate(frozen, { assumptions: { wacc: 0.1, ebitMargin: { value: [0.25, 0.25, 0.25, 0.25, 0.25], source: 'user_provided' } } });
  F.applyAssumptionChanges(frozen, F.parseAssumptionChanges('Use a 10% WACC and an operating margin of 25%'));
  F.attributeChange(frozen, F.scenarioSpec(frozen, F.DEFAULT_SCENARIOS[2].changes));
  assert.equal(JSON.stringify(frozen), before);
  const noMinority = F.runDcf(BASE);
  assert.equal(noMinority.bridge.components.some((c) => c.key === 'preferred'), false);
  assert.ok(noMinority.bridge.notReported.includes('Preferred equity'), 'disclosed, not shown as a zero line');
  const v2 = fs.readFileSync('src/lib/sonar/valuation/model.js', 'utf8');
  assert.equal(/minority: num\(c\.minority\) \|\| 0/.test(v2), false);
});

test('QA10. the planner reaches the modelling operations for the six QA prompts', () => {
  const p = (q) => F.planModelling(q);
  assert.ok(p('Build a Microsoft DCF.').ops.includes('build_dcf'));
  assert.deepEqual(p('Compare Alphabet with its peers.').focus[0], 'comps');
  assert.ok(p('Show NVIDIA valuation sensitivity.').ops.includes('sensitivity'));
  const w = p('Change WACC to 10%.');
  assert.ok(w.ops.includes('recalculate_dcf'));
  assert.deepEqual(w.changes.recognized, ['wacc']);
  const cap = p('Keep the existing model but increase capex.');
  assert.equal(cap.changes, null, 'no number is invented for a direction');
  assert.equal(cap.needsMagnitude[0].key, 'capexPct');
  assert.equal(cap.preferredSensitivity, 'capexMargin');
  assert.ok(cap.ops.includes('sensitivity'));
  const rec = p('Explain why DCF and comparable valuations disagree.');
  assert.equal(rec.focus[0], 'reconcile');
  assert.ok(rec.ops.includes('reconcile') && rec.ops.includes('build_dcf') && rec.ops.includes('select_peers'));
});

test('QA11. a follow-up reruns from the parent snapshot: one assumption changes, facts and engine version stay', () => {
  const first = F.buildModelling({ inputs: V2I, meta: META, question: 'Build a Microsoft DCF.' });
  const parentSnap = { id: first.dcf.snapshot.id, engineVersion: first.engineVersion, spec: first.dcf.snapshot.spec };
  /* The next day's data moved: revenue and cash changed. */
  const moved = { ...V2I, revenue: 250e9, cash: 90e9 };
  const fu = F.buildModelling({ inputs: moved, meta: META, question: 'Change WACC to 10%.', previous: parentSnap });
  assert.equal(fu.basis.kind, 'previous_snapshot');
  assert.deepEqual(fu.basis.factDrift.sort(), ['baseline', 'bridge']);
  assert.deepEqual(fu.dcf.snapshot.spec.baseline, parentSnap.spec.baseline, 'reported facts preserved');
  assert.deepEqual(fu.dcf.snapshot.spec.bridge, parentSnap.spec.bridge);
  assert.deepEqual(fu.dcf.diff.changedAssumptions, ['wacc']);
  assert.deepEqual(fu.dcf.diff.changedFacts, []);
  assert.equal(fu.dcf.snapshot.engineVersion, parentSnap.engineVersion);
  assert.equal(F.valueOf(fu.dcf.snapshot.spec.assumptions.wacc), 0.1);
  /* Without a parent snapshot the follow-up still changes only the WACC on fresh facts. */
  const fresh = F.buildModelling({ inputs: V2I, meta: META, question: 'Change WACC to 10%.' });
  assert.equal(fresh.basis.kind, 'fresh');
  assert.deepEqual(fresh.dcf.diff.changedAssumptions, ['wacc']);
});

test('QA12. the DCF and comps reconciliation states deterministic, non-averaged differences', () => {
  const sub = { ...subject, ebitda: 100, revenue: 380 };
  const cmp = F.compareValuation(sub, peerRows, { multiples: ['ev_revenue', 'ev_ebitda'] });
  const r = F.reconcileValuations(F.runDcf(BASE), cmp, sub);
  close(r.dcfEvEbitda, F.runDcf(BASE).enterpriseValue / 100);
  assert.equal(r.peerMedianEvEbitda, C.ev_ebitda_median);
  r.rows.forEach((x) => close(x.gap, x.compsPerShare / r.dcfPerShare - 1));
  assert.ok(r.findings.some((f) => /trailing EBITDA against a peer median/.test(f)));
  assert.match(r.note, /not averaged/);
});

test('QA13. production wiring: route, engine, fetch, model and telemetry carry the follow-up snapshot', async () => {
  const route = fs.readFileSync('src/app/api/sonar/research/route.js', 'utf8');
  assert.ok(route.includes('modellingFollowUp:') && route.includes('parent.report?.modelSnapshot'));
  const engine = fs.readFileSync('src/lib/sonar/engine/engine.js', 'utf8');
  assert.ok(engine.includes('modellingFollowUp?.ticker') && engine.includes('previousModel: modellingFollowUp?.previousModel'));
  assert.ok(fs.readFileSync('src/lib/sonar/valuation/fetch.js', 'utf8').includes('previousModel,'));
  assert.ok(fs.readFileSync('src/lib/sonar/valuation/model.js', 'utf8').includes('previous: previousModel'));
  const T = await import('@/lib/sonar/engine/telemetry');
  const m = F.buildModelling({ inputs: V2I, meta: META, question: 'Build a DCF' });
  const snap = T.modelSnapshotOf({ modelling: m });
  assert.equal(snap.id, m.dcf.snapshot.id);
  assert.equal(snap.engineVersion, 'finmodel-6.6.0');
  assert.ok(JSON.stringify(snap).length < 8000, 'small enough to keep with every run');
  assert.equal(T.modelSnapshotOf(null), null);
});

test('QA14. renderer: one DCF per page, honest states, no network or model call from the workbench', () => {
  const vs = fs.readFileSync('src/components/sonar/valuation/ValuationSection.jsx', 'utf8');
  assert.ok(vs.includes('workbench ? null : <Dcf') && vs.includes('workbench ? null : <Scenarios'));
  assert.ok(vs.includes("waccGrowth: null"), 'the v2 WACC x growth grid is not repeated next to the 6.6 one');
  const wb = fs.readFileSync('src/components/sonar/valuation/ModellingWorkbench.jsx', 'utf8');
  assert.equal(/fetch\(|anthropic|\/api\//i.test(wb), false);
  assert.ok(wb.includes('aria-pressed'), 'toggle buttons, not an incomplete tab pattern');
  assert.ok(wb.includes('needsMagnitude') && wb.includes("basis?.kind === 'previous_snapshot'"));
  const css = fs.readFileSync('src/components/sonar/valuation/valuation.css', 'utf8');
  assert.ok(/\.vsn-tablewrap \{[^}]*position: relative/.test(css), 'sr-only spans stay inside the scroll container');
  assert.ok(css.includes('fit-content(65%)'), 'long assumption notes wrap instead of overlapping the label');
  const model = fs.readFileSync('src/lib/sonar/valuation/model.js', 'utf8');
  assert.ok(model.includes('scen: modelling?.scenarios?.length ? modelling.scenarios : scen'), 'conclusion quotes the scenarios on the page');
  const fetchSrc = fs.readFileSync('src/lib/sonar/valuation/fetch.js', 'utf8');
  assert.ok(fetchSrc.includes('peerStatements(p, ms)') && /Promise\.all\(\[\s*Promise\.all\(sel\.peers\.map\(\(p\) => peerRow/.test(fetchSrc), 'peer rows and statements in one wave');
});

test('QA15. a bank\'s conclusion states the unsupported reason, and metrics separate missing from not meaningful', () => {
  const hist = { asOf: '2026-11-29', lookbackYears: 5, metrics: [], coverage: {}, ttm: { revenue: 1e10, operatingIncome: 3e9, da: 1e8, capex: 1e8 }, current: { sharesDiluted: 1e9, debt: 1e10, cash: 1e9, marketCap: 1e11 }, growth: {}, capexHistory: [] };
  const m = V.buildValuationModel({ history: hist, market: { beta: 1, riskFree: 0.04 }, subject: { industry: 'Banks - Regional' }, meta: { currency: 'USD', industry: 'Banks - Regional', ticker: 'BNK' } });
  const risk = m.conclusion.find((c) => c.kind === 'risk');
  assert.match(risk.text, /Unsupported for this business type/);
  assert.equal(/not available/.test(risk.text), false);
  const met = F.computeMetrics({ revenue: 100, operatingIncome: 10 }, {});
  assert.match(met.grossMargin.reason, /^Not available: gross profit not reported/);
  assert.match(F.computeMetrics({ revenue: -5, operatingIncome: 10 }, {}).operatingMargin.reason, /^Not meaningful: revenue not positive/);
});
