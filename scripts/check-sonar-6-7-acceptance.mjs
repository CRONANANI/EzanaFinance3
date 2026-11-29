/**
 * Sonar 6.7 production acceptance (Nov 29 2026): the methodology checks on the delivered
 * report, reported free cash flow history, the technical panel for standard and deep runs,
 * saved-copy panels and the board's technical limitations.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-7-acceptance.mjs
 *
 * Deterministic: no network, no model call (the no-LLM guard records any request).
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const A = await import('../src/lib/sonar/analysts/audit.js');
const H = await import('../src/lib/sonar/valuation/history.js');
const V = await import('../src/lib/sonar/valuation/model.js');
const VM = await import('../src/lib/sonar/valuation/metrics.js');
const TP = await import('../src/lib/sonar/engine/technical-panel.js');
const TX = await import('../src/lib/sonar/dashboard/technical.js');
const S = await import('../src/lib/sonar/saved.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const DCF_Q =
  'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.';

function model(extraHistory = {}) {
  return V.buildValuationModel({
    history: {
      asOf: '2026-11-29',
      lookbackYears: 5,
      metrics: [],
      coverage: {},
      ttm: { revenue: 281.7e9, operatingIncome: 128e9, da: 34e9, capex: 64e9, netIncome: 101e9 },
      current: { sharesDiluted: 7.47e9, debt: 60e9, cash: 94e9, marketCap: 3.6e12, price: 482 },
      growth: { revenue3y: 0.14 },
      capexHistory: [],
      ...extraHistory,
    },
    market: { beta: 0.9, riskFree: 0.042 },
    meta: { currency: 'USD', ticker: 'MSFT' },
    subject: {},
    question: DCF_Q,
  });
}

/* ── methodology checks ─────────────────────────────────────────────────── */

/* The representative Microsoft DCF contract (docs/SONAR_6_7_PRODUCTION_ACCEPTANCE.md §4). */
function contract() {
  const m = model();
  m.asOf = '2026-11-29';
  const metrics = VM.valuationMetrics(m);
  const r = m.modelling.dcf.result;
  const sc = Object.fromEntries(m.modelling.scenarios.map((s) => [s.id, s.perShare]));
  const marked = [
    {
      marker: 'S1',
      title: 'Microsoft Form 10-K, fiscal 2025',
      text: 'Additions to property and equipment were $64.6 billion.',
      period: { label: 'FY2025' },
      date: '2025-07-30',
    },
    { marker: 'S2', title: 'MSFT last close', text: 'Close $482.00', date: '2026-11-27' },
    {
      marker: 'S3',
      title: 'Analyst consensus price target',
      text: 'Mean target $575',
      date: '2025-03-01',
      stale: true,
    },
  ];
  const report = {
    executiveConclusion: {
      text: `Microsoft's modelled value is $${r.perShare.toFixed(2)} per share at a ${(r.assumptions.wacc.value * 100).toFixed(2)}% discount rate.`,
      markers: [],
      metrics: ['M:dcf_value_per_share', 'M:dcf_wacc'],
    },
    keyFindings: [
      {
        id: 'f1',
        title: 'Capex is elevated',
        explanation: 'Capital spending of $64.6 billion is set against a $482 share price.',
        markers: ['S1', 'S2'],
      },
      {
        id: 'f2',
        title: 'Scenario range is wide',
        explanation: `Bear $${sc.bear.toFixed(2)} and bull $${sc.bull.toFixed(2)} per share.`,
        markers: [],
        metrics: ['M:dcf_bear_per_share', 'M:dcf_bull_per_share'],
      },
      {
        id: 'f3',
        title: 'Street is above the model',
        explanation: 'The consensus target is $575.',
        markers: ['S3'],
      },
    ],
    limitations: [],
  };
  return { report, marked, metrics };
}

test('all eleven checks on the representative DCF contract: draft and delivered results', () => {
  const { report, marked, metrics } = contract();
  const disclosed = A.discloseMixedPeriods(report, marked);
  assert.deepEqual(
    disclosed.annotated,
    ['f1'],
    'the finding mixing FY2025 and a 2026 price names both years',
  );
  assert.match(disclosed.report.keyFindings[0].explanation, /Figures span 2025 and 2026/);
  const draft = A.auditReport({ report: disclosed.report, marked, metrics });
  assert.equal(draft.total, 11);
  assert.deepEqual(
    draft.checks.filter((c) => !c.pass).map((c) => c.id),
    ['stale_flagged'],
  );
  const delivered = A.applyAuditFixes(disclosed.report, draft.fixes);
  assert.ok(delivered.limitations.some((l) => /^Not current: Analyst consensus/.test(l)));
  const final = A.finalizeAudit(draft, { report: delivered, marked, metrics });
  assert.equal(final.passed, 11);
  assert.deepEqual(final.initial, { passed: 10, total: 11, failed: ['stale_flagged'] });
  assert.deepEqual(final.resolvedByFixes, ['stale_flagged']);
});

test('periods: computed metrics carry their period; TTM names one; no period still fails', () => {
  const metrics = [
    { id: 'a', value: 163.58, period: { label: 'as of 2026-11-29' } },
    { id: 'b', value: 42.1 },
  ];
  const run = (text, ms) =>
    A.auditReport({
      report: { keyFindings: [{ id: 'x', title: text, metrics: ms }] },
      metrics,
    }).checks.find((c) => c.id === 'periods_present').pass;
  assert.equal(run('Value is $163.58 per share', ['M:a']), true);
  assert.equal(run('Margin is 42.1%', ['M:b']), false, 'a metric without a period is not dated');
  assert.equal(run('TTM margin is 42.1%', ['M:b']), true);
  assert.equal(run('Margin over the trailing twelve months is 42.1%', ['M:b']), true);
  assert.equal(run('Margin is 42.1%', []), false, 'no record and no metric: no period');
});

test('mixed dates: fiscal-year labels count (FY2025 was invisible to the old pattern)', () => {
  const marked = [
    { marker: 'S1', title: '10-K', text: 'x 64.6', period: { label: 'FY2025' } },
    { marker: 'S2', title: 'close', text: '482', date: '2026-11-27' },
  ];
  const report = {
    keyFindings: [{ id: 'f', title: 'Capex 64.6 against 482', markers: ['S1', 'S2'] }],
  };
  const c = A.auditReport({ report, marked }).checks.find((x) => x.id === 'mixed_dates_disclosed');
  assert.equal(c.pass, false, 'detected now');
  const fixed = A.discloseMixedPeriods(report, marked).report;
  assert.equal(
    A.auditReport({ report: fixed, marked }).checks.find((x) => x.id === 'mixed_dates_disclosed')
      .pass,
    true,
  );
  const same = { keyFindings: [{ id: 'g', title: '64.6 and 482', markers: ['S1'] }] };
  assert.deepEqual(A.discloseMixedPeriods(same, marked).annotated, [], 'one year, no note');
});

test('confidence reads the draft audit; the methodology view shows both results', () => {
  const eng = read('src/lib/sonar/engine/engine.js');
  assert.match(eng, /report = discloseMixedPeriods\(report, markedF\)\.report;/);
  assert.match(eng, /audit = finalizeAudit\(audit, \{/);
  assert.match(
    eng,
    /audit: audit\?\.initial \? \{ passed: audit\.initial\.passed, total: audit\.initial\.total \} : audit/,
  );
  const view = read('src/components/sonar/research/MethodologySection.jsx');
  assert.match(view, /The writer&apos;s draft passed/);
});

/* ── reported free cash flow history ────────────────────────────────────── */

function rawQuarters({ fiscal = false, eurAt = -1, drop = -1 } = {}) {
  const ends = [
    '2023-09-30',
    '2023-12-31',
    '2024-03-31',
    '2024-06-30',
    '2024-09-30',
    '2024-12-31',
    '2025-03-31',
    '2025-06-30',
    '2025-09-30',
    '2025-12-31',
    '2026-03-31',
    '2026-06-30',
    '2026-09-30',
  ];
  const fq = (d) => ({ '09': 'Q1', 12: 'Q2', '03': 'Q3', '06': 'Q4' })[d.slice(5, 7)];
  const fy = (d) => String(Number(d.slice(0, 4)) + (['09', '12'].includes(d.slice(5, 7)) ? 1 : 0));
  const meta = (d, i) => ({
    date: d,
    reportedCurrency: i === eurAt ? 'EUR' : 'USD',
    ...(fiscal ? { period: fq(d), fiscalYear: fy(d) } : {}),
  });
  const keep = (_, i) => i !== drop;
  return {
    income: ends
      .map((d, i) => ({
        ...meta(d, i),
        revenue: 60e9 + i * 1e9,
        operatingIncome: 27e9,
        depreciationAndAmortization: 6e9,
        weightedAverageShsOutDil: 7.47e9,
      }))
      .filter(keep),
    cashflow: ends
      .map((d, i) => ({
        ...meta(d, i),
        operatingCashFlow: 30e9 + i * 5e8,
        capitalExpenditure: -(10e9 + i * 1e9),
        finalLink: `https://www.sec.gov/x/${i}.htm`,
      }))
      .filter(keep),
    balance: [],
    caps: [],
  };
}

test('reported FCF: fiscal years, OCF minus capex, no overlap, filings kept', () => {
  const h = H.buildValuationHistory(rawQuarters({ fiscal: true }), { now: new Date('2026-11-29') });
  assert.deepEqual(
    h.cashFlowHistory.map((x) => x.label),
    ['FY2026', 'FY2025', 'FY2024'],
  );
  for (const w of h.cashFlowHistory) {
    assert.equal(w.fcf, w.operatingCashFlow - w.capex);
    assert.equal(w.quarters.length, 4);
    assert.equal(w.sources.length, 4);
    assert.equal(w.basis, 'fiscal_year');
    assert.ok(w.capex > 0, 'capex taken as a positive outflow');
  }
  const all = h.cashFlowHistory.flatMap((w) => w.quarters);
  assert.equal(new Set(all).size, all.length, 'no quarter in two windows');
  const trailing = H.buildValuationHistory(rawQuarters(), { now: new Date('2026-11-29') });
  assert.ok(trailing.cashFlowHistory.every((w) => w.basis === 'trailing_twelve_months'));
  const tq = trailing.cashFlowHistory.flatMap((w) => w.quarters);
  assert.equal(new Set(tq).size, tq.length);
});

test('reported FCF: mixed currency and gaps are refused, never filled', () => {
  const eur = H.buildValuationHistory(rawQuarters({ fiscal: true, eurAt: 11 }), {
    now: new Date('2026-11-29'),
  });
  assert.ok(
    !eur.cashFlowHistory.some((w) => w.label === 'FY2026'),
    'a window with a EUR quarter is dropped',
  );
  const gap = H.buildValuationHistory(rawQuarters({ fiscal: true, drop: 10 }), {
    now: new Date('2026-11-29'),
  });
  assert.ok(
    !gap.cashFlowHistory.some((w) => w.label === 'FY2026'),
    'a missing quarter breaks the window',
  );
});

test('reported FCF reaches the model and the writer with its own period, apart from FCFF', () => {
  const cfh = [
    {
      period: '2026-06-30',
      label: 'FY2026',
      basis: 'fiscal_year',
      quarters: [],
      revenue: 281e9,
      operatingCashFlow: 136e9,
      capex: 64e9,
      fcf: 72e9,
      currency: 'USD',
      sources: [],
    },
  ];
  const m = model({ cashFlowHistory: [...cfh, { ...cfh[0], label: 'FY2025', currency: 'EUR' }] });
  assert.deepEqual(
    m.history.cashFlowHistory.map((x) => x.label),
    ['FY2026'],
    'other currencies are dropped',
  );
  const met = VM.valuationMetrics(m).find((x) => x.id === 'fcf_reported_fy2026');
  assert.equal(met.value, 72e9);
  assert.equal(met.period.label, 'FY2026');
  assert.match(met.method, /Operating cash flow minus capital expenditure/);
  const wb = read('src/components/sonar/valuation/ModellingWorkbench.jsx');
  /* Nov 29 universal repair: the cash flow card draws the two measures as separate series. */
  assert.match(wb, /FCF, reported \(OCF minus capex\)/);
  assert.match(wb, /FCFF, model \(unlevered\)/);
  assert.match(wb, /They are different measures, shown side by side, not one series/);
});

/* ── technical panel ────────────────────────────────────────────────────── */

const NOW = new Date('2026-11-27T21:00:00Z');
function bars() {
  const out = [];
  let p = 180;
  for (let i = 300; i >= 0; i -= 1) {
    const d = new Date(NOW.getTime() - i * 86400000);
    if ([0, 6].includes(d.getUTCDay())) continue;
    p *= 1 + Math.sin(i / 9) * 0.012 - 0.002;
    out.push({
      date: d.toISOString().slice(0, 10),
      open: p * 0.995,
      high: p * 1.012,
      low: p * 0.985,
      close: p,
      volume: 2e8,
    });
  }
  return out;
}

test('technical panel: validated candles and RSI from provider bars; closes stay a line', async () => {
  const ok = await TP.buildTechnicalPanel({
    ticker: 'nvda',
    label: 'NVIDIA',
    now: NOW,
    getOhlcv: async () => ({ bars: bars(), source: 'fmp', adjustment: 'splits' }),
  });
  assert.equal(ok.status, 'ok');
  assert.equal(ok.section.symbol, 'NVDA');
  const chk = TX.validateTechnicalSection(ok.section);
  assert.ok(chk.ok && chk.ohlc && chk.hasRsi && chk.hasVolume);
  assert.equal(TX.technicalCandidate(ok.section, chk).vis.type, 'candlestick');
  assert.match(ok.section.adjustment, /Split-adjusted/);
  const closes = bars().map(({ date, close }) => ({ date, close }));
  const c = await TP.buildTechnicalPanel({
    ticker: 'NVDA',
    now: NOW,
    getOhlcv: async () => ({ bars: closes }),
  });
  assert.equal(
    TX.technicalCandidate(c.section, TX.validateTechnicalSection(c.section)).vis.type,
    'line',
    'never candles from closes',
  );
});

test('technical panel: short, failed, slow or stale data is stated, not estimated', async () => {
  const short = await TP.buildTechnicalPanel({
    ticker: 'NVDA',
    now: NOW,
    getOhlcv: async () => ({ bars: bars().slice(-12) }),
  });
  assert.equal(short.status, 'unavailable');
  assert.match(short.reason, /nothing is estimated/);
  assert.equal(
    (
      await TP.buildTechnicalPanel({
        ticker: 'NVDA',
        now: NOW,
        getOhlcv: async () => {
          throw new Error('down');
        },
      })
    ).status,
    'unavailable',
  );
  assert.equal(
    (
      await TP.buildTechnicalPanel({
        ticker: 'NVDA',
        now: NOW,
        ms: 30,
        getOhlcv: () => new Promise((r) => setTimeout(() => r({ bars: bars() }), 300)),
      })
    ).status,
    'unavailable',
  );
  const stale = await TP.buildTechnicalPanel({
    ticker: 'NVDA',
    now: new Date('2026-12-10'),
    getOhlcv: async () => ({ bars: bars() }),
  });
  assert.equal(stale.section.stale, true);
  assert.match(stale.section.staleNote, /13 days old/);
  assert.equal(TP.wantsTechnical('Is NVIDIA technically oversold?'), true);
  assert.equal(TP.wantsTechnical("What is Microsoft's intrinsic value?"), false);
});

test('technical panel wiring: engine emits it for technical questions; no price-contract flag', () => {
  const eng = read('src/lib/sonar/engine/engine.js');
  assert.match(eng, /wantsTechnical\(spec\.rawQuery \|\| query\)/);
  assert.match(
    eng,
    /emit\('panel', \{ source: 'technical', layout: \{ technical: tech\.section \} \}\)/,
  );
  assert.match(eng, /!evidenceOverride && depth !== 'quick'/);
  const tp = read('src/lib/sonar/engine/technical-panel.js');
  assert.ok(!/process\.env/.test(tp), 'reads no feature flag');
  assert.ok(!/anthropic|synthesize/i.test(tp), 'no model call');
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(
    rb,
    /techPanel\?\.unavailable \? techPanel\.reason : null, techPanel\?\.staleNote \|\| null/,
  );
  assert.match(rb, /\[\.\.\.techNotes, \.\.\.limitations\]/, 'technical limits lead the list');
});

/* ── saved copies keep the dashboard's panels ──────────────────────────── */

test('saved copies keep the valuation and technical panels until last', () => {
  const big = 'x'.repeat(S.SAVED_SNAPSHOT_MAX_BYTES);
  const fit = S.fitSnapshot({
    report: {},
    panels: { dataset: big, valuation: { v: 1 }, technical: { t: 1 } },
  });
  assert.deepEqual(fit.trimmed, ['dataset panels']);
  assert.deepEqual(Object.keys(fit.snapshot.panels).sort(), ['technical', 'valuation']);
});

test('no request or model call during the suite', () => {
  assert.equal(llmRequests.length, 0);
});
