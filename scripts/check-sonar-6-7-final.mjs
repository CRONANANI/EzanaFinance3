/**
 * Sonar 6.7 final integration: deterministic tests (Nov 30 2026).
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-7-final.mjs
 *
 * Covers what the final-integration brief adds on top of the 6.7 architectural repair
 * (ownership.js, check-sonar-live-regression): the correlation owner, basic statistically
 * valid return correlation (benchmark 02), government coverage-first disclosure and the
 * full-width valuation and technical leads. No network, no database, no model
 * calls: the no-LLM guard fails the run on any provider request.
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const RB = await import('../src/lib/sonar/research-board.js');
const Q = await import('../src/lib/sonar/quant/correlation.js');
const CP = await import('../src/lib/sonar/engine/correlation-panel.js');
const O = await import('../src/lib/sonar/dashboard/ownership.js');
const Fx = await import('../src/lib/sonar/dashboard/fixtures.js');
const VP = await import('../src/lib/sonar/dashboard/valuation-parts.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('correlation is an owner family: price data direct, news context, macro unrelated', () => {
  const o = O.ownerOf('correlation');
  assert.equal(o.family, 'correlation');
  assert.equal(o.providesSummary, true);
  assert.equal(O.relevanceOf('market', o), 'direct');
  assert.equal(O.relevanceOf('news', o), 'context');
  assert.equal(O.relevanceOf('macro', o), 'unrelated');
});

test('the board takes the correlation owner only when no composed analysis owns it', () => {
  const src = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(
    src,
    /compositionOwner\(state\.composition\) \|\| \(corrOk \? ownerOf\('correlation'\) : null\)/,
  );
  assert.match(src, /<CorrelationDashboard section=\{corrSection\} \/>/);
  /* A computed correlation always gets the board, even with no model findings. */
  assert.match(
    read('src/components/sonar/research/ResearchReport.jsx'),
    /Boolean\(state\?\.panels\?\.correlation\)/,
  );
  /* The saved snapshot keeps the correlation section. */
  assert.match(
    read('src/lib/sonar/saved.js'),
    /KEEP = \['valuation', 'technical', 'correlation'\]/,
  );
});

test('government answers lead with coverage; missing years are missing, not zero', () => {
  const cov = RB.contractCoverage([
    {
      id: 'contracts_by_year',
      title: 'Federal contract obligations by fiscal year',
      unit: 'USD',
      series: [
        { x: '2021', y: 10 },
        { x: '2023', y: 20 },
        { x: '2024', y: 30 },
      ],
    },
  ]);
  assert.equal(cov.span, 'FY2021 to FY2024');
  assert.deepEqual(cov.missing, [2022]);
  assert.match(cov.text, /^Coverage first/);
  assert.match(cov.text, /missing, not as zero/);
  assert.match(cov.text, /not recognized revenue/);
  assert.equal(RB.contractCoverage([{ id: 'rates', title: 'Policy rates' }]), null);
});

test('the technical price chart is full width; the valuation lead leads a row it shares', () => {
  const src = read('src/lib/sonar/dashboard/valuation-parts.js');
  /* Jan 2 2027, the owner's layout directive: the cash flow shares its row with the assumptions. */
  assert.match(src, /valuation_cashflow: \{[\s\S]{0,200}wide: 8, min: 7/);
  assert.match(read('src/lib/sonar/dashboard/compose.js'), /c\.preferSpan \|\| VISUAL_SPANS/);
  assert.match(
    read('src/components/sonar/research/ResearchBoard.jsx'),
    /preferSpan: \{ wide: 12, min: 8, mid: 6, minHeight: 360 \}/,
  );
  void VP;
});

/* ── correlation math ───────────────────────────────────────────────── */

const day = (i) => new Date(Date.parse('2026-01-02') + i * 86400000).toISOString().slice(0, 10);
const path = (rets) => {
  let p = 100;
  return [
    { date: day(0), close: p },
    ...rets.map((r, i) => ({ date: day(i + 1), close: (p *= Math.exp(r)) })),
  ];
};

test('pearson is exact on known series and undefined on a constant series', () => {
  assert.equal(Q.pearson([1, 2, 3, 4], [2, 4, 6, 8]).r.toFixed(6), '1.000000');
  assert.equal(Q.pearson([1, 2, 3, 4], [8, 6, 4, 2]).r.toFixed(6), '-1.000000');
  assert.equal(Q.pearson([1, 2, 3], [5, 5, 5]).r, null);
});

test('correlation uses aligned daily returns, never price levels', () => {
  /* Two trending prices with independent alternating returns: levels correlate strongly, returns do not. */
  const n = 120;
  const a = Array.from({ length: n }, (_, i) => 0.01 + (i % 2 ? 0.02 : -0.02));
  const b = Array.from({ length: n }, (_, i) => 0.01 + (i % 4 < 2 ? 0.02 : -0.02));
  const m = Q.correlationMatrix({ A: path(a), B: path(b) });
  assert.equal(m.observations, n);
  assert.ok(Math.abs(m.matrix[0][1]) < 0.2, `returns r ${m.matrix[0][1]}`);
  assert.equal(m.matrix[0][0], 1);
  assert.equal(m.matrix[0][1], m.matrix[1][0]);
});

test('dates are intersected, and a pair below the minimum gets no coefficient (null, not zero)', () => {
  const rets = Array.from({ length: 80 }, (_, i) => Math.sin(i) / 50);
  const full = path(rets);
  const short = full.slice(0, 30);
  const m = Q.correlationMatrix({ A: full, B: full, C: short }, { minObservations: 60 });
  const ia = m.tickers.indexOf('A');
  const ic = m.tickers.indexOf('C');
  assert.equal(m.matrix[ia][ic], null);
  assert.ok(m.insufficient.length >= 1);
});

test('the correlation panel withholds output when bars carry no stated adjustment', async () => {
  const rets = Array.from({ length: 150 }, (_, i) => Math.cos(i) / 60);
  const bars = path(rets).map((b) => ({
    ...b,
    open: b.close,
    high: b.close,
    low: b.close,
    volume: 1,
  }));
  const out = await CP.buildCorrelationPanel({
    question: 'How closely did NVDA and AMD move together in 2026?',
    now: new Date('2026-11-30T00:00:00Z'),
    getOhlcv: async () => ({ bars, source: 'cache', adjustment: null }),
  });
  assert.equal(out.status, 'unavailable');
  assert.ok(out.excluded.every((e) => /adjustment/.test(e.reason)));
});

test('the correlation panel computes for split-adjusted bars and states the basis', async () => {
  const rets = Array.from({ length: 150 }, (_, i) => Math.cos(i) / 60);
  const bars = path(rets);
  const out = await CP.buildCorrelationPanel({
    question: 'How closely did the big chip stocks move together in 2026?',
    now: new Date('2026-11-30T00:00:00Z'),
    getOhlcv: async () => ({ bars, source: 'fmp', adjustment: 'splits' }),
  });
  assert.equal(out.status, 'ok');
  assert.equal(out.section.universe.id, 'large_us_semis');
  assert.equal(out.section.period.label, '2026 to date');
  assert.match(out.section.basis, /dividends not included/);
});

test('universe and period resolution', () => {
  assert.equal(CP.correlationUniverse('How correlated are NVDA, AMD and INTC?').tickers.length, 3);
  assert.equal(CP.correlationUniverse('How correlated is the weather?'), null);
  const p = CP.correlationPeriod('in 2025', new Date('2026-11-30T00:00:00Z'));
  assert.deepEqual([p.from, p.to, p.label], ['2025-01-01', '2025-12-31', '2025']);
  assert.equal(
    CP.correlationPeriod('recently', new Date('2026-11-30T00:00:00Z')).label,
    'trailing twelve months',
  );
});

test('the correlation Desk Summary states computed figures and withholds model numbers', () => {
  const st = Fx.fixtureByKey('corr-semis').build();
  const sec = st.panels.correlation;
  assert.equal(sec.tickers.length, 8);
  const r = RB.correlationDeskReport(sec, { modelSummary: st.run.summary });
  assert.match(r.headline, /average pairwise correlation/);
  assert.equal(r.interpretation, null);
  assert.equal(r.withheld.length, 1);
  assert.ok(r.takeaways.length <= 3);
  const k = RB.correlationKpis(sec);
  assert.equal(k.length, 4);
  assert.ok(k.every((t) => t.value && t.value !== 'n/a'));
});

/* ── release remediation (Nov 30 2026) ─────────────────────────────── */

const { packRows } = await import('../src/lib/sonar/dashboard/layout.js');
const LV = await import('../src/lib/sonar/dashboard/technical-levels.js');

test('layout: no grid span above its grid, the context cell is a 6-column mid span', () => {
  const src = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(src, /id: 'additional-context', span: 12, mid: 6/);
  /* Jan 2 2027: the spans come from the shared grid's packing, which never passes its own columns. */
  for (const p of packRows(
    [13, 40, 0, 6].map((span, i) => ({ id: `c${i}`, span, min: span, h: 200 })),
  ))
    assert.ok(p.span >= 1 && p.span <= 12);
  assert.doesNotMatch(src, /mid: 12/);
  /* The technical x-axis label near the right edge ends at its tick. */
  assert.match(
    read('src/components/sonar/adaptive/SonarTechnicalChart.jsx'),
    /t\.left > 85 \? 'translateX\(-100%\)'/,
  );
  /* The valuation assumptions fieldset can shrink on a 320px screen. */
  assert.match(
    read('src/components/sonar/valuation/valuation.css'),
    /\.vsn-mw-controls \{[^}]*min-width: 0;[^}]*minmax\(min\(100%, 220px\), 1fr\)/,
  );
});

test('a lead visual that prefers the full width keeps it (technical price chart)', () => {
  assert.match(
    read('src/lib/sonar/dashboard/compose.js'),
    /if \(lead\.preferSpan\?\.wide === 12\) lead\.span = \{ \.\.\.lead\.span, wide: 12 \}/,
  );
});

test('correlation never mixes adjustment bases; the minority basis is excluded with a reason', async () => {
  const rets = Array.from({ length: 150 }, (_, i) => Math.cos(i) / 60);
  const bars = path(rets);
  const out = await CP.buildCorrelationPanel({
    question: 'How closely did NVDA, AMD and INTC move together in 2026?',
    now: new Date('2026-11-30T00:00:00Z'),
    getOhlcv: async (t) =>
      t === 'INTC'
        ? { bars, source: 'alpaca', adjustment: 'splits_dividends' }
        : { bars, source: 'fmp', adjustment: 'splits' },
  });
  assert.equal(out.status, 'ok');
  assert.deepEqual(out.section.tickers.sort(), ['AMD', 'NVDA']);
  assert.match(out.section.excluded.find((e) => e.ticker === 'INTC').reason, /bases are not mixed/);
  assert.equal(out.section.provenance.adjustment, 'splits');
  assert.deepEqual(out.section.provenance.providers, ['fmp']);
});

test("correlation provenance counts each stock's missing sessions against the union", () => {
  const full = path(Array.from({ length: 70 }, (_, i) => Math.sin(i) / 40));
  const gap = full.filter((_, i) => i !== 10 && i !== 20);
  const pv = CP.correlationProvenance({ A: full, B: gap }, { A: 'fmp', B: 'fmp' }, false);
  assert.equal(pv.unionSessions, full.length);
  assert.equal(pv.coverage.A.missing, 0);
  assert.equal(pv.coverage.B.missing, 2);
  assert.equal(pv.adjustment, 'splits');
});

test('correlation evidence: the price provider and the method enter the evidence registry', () => {
  const sec = Fx.fixtureByKey('corr-semis').build().panels.correlation;
  const ev = RB.correlationEvidence(sec);
  const data = ev.find((e) => e.category === 'market_data');
  const calc = ev.find((e) => e.category === 'calculated');
  assert.match(data.title, /Financial Modeling Prep/);
  assert.match(data.text, /2026-01-02 to 2026-11-19/);
  assert.match(data.text, /split-adjusted/);
  assert.match(calc.text, /Daily log returns/);
  assert.match(calc.text, /at least 60 overlapping returns/);
  assert.match(calc.text, /Overlapping returns per pair: 226/);
  assert.match(calc.text, /INTC 3/);
  /* The Desk Summary sources and the Evidence menu read the same records. */
  const res = RB.researchResources({ run: { evidence: ev } });
  assert.ok(res.some((r) => r.kind === 'dataset' && r.label === 'Financial Modeling Prep'));
  assert.equal(RB.correlationEvidence({ unavailable: true }).length, 0);
});

test('contract years: recorded, recorded zero, no record, in progress and outside coverage', () => {
  const st = Fx.fixtureByKey('gov-coverage-states').build();
  const v = st.analysis.visualizations[0];
  const r = RB.contractYearStates(v, { now: new Date('2026-11-30T00:00:00Z') });
  assert.equal(r.fyNow, 2027);
  const s = Object.fromEntries(r.years.map((y) => [y.fy, y.state]));
  assert.deepEqual(s, {
    2019: 'unknown',
    2020: 'observed',
    2021: 'missing',
    2022: 'observed',
    2023: 'observed_zero',
    2024: 'observed',
    2025: 'observed',
    2026: 'observed',
    2027: 'incomplete',
  });
  assert.equal(r.years.find((y) => y.fy === 2021).value, null);
  assert.equal(r.years.find((y) => y.fy === 2023).value, 0);
  /* Federal fiscal year: October starts the next one. */
  assert.equal(RB.federalFiscalYear(new Date('2026-09-30T12:00:00Z')), 2026);
  assert.equal(RB.federalFiscalYear(new Date('2026-10-01T12:00:00Z')), 2027);
  /* Not a government chart, or not fiscal years: no year states. */
  assert.equal(RB.contractYearStates({ id: 'rates', title: 'Policy rates', series: [] }), null);
  assert.equal(
    RB.contractYearStates({
      id: 'agency',
      title: 'Obligations by awarding agency',
      series: [
        { x: 'DoD', y: 1 },
        { x: 'DHS', y: 2 },
      ],
    }),
    null,
  );
});

const bar = (date, o, h, l, c) => ({ date, open: o, high: h, low: l, close: c });
const dayN = (i) => new Date(Date.parse('2026-01-02') + i * 86400000).toISOString().slice(0, 10);

test('price levels: swing pivots within one ATR form a level; none is never invented', () => {
  /* A saw-tooth: peaks at 110 every 20 bars, troughs at 90, closing at 100 on the way up. */
  const bars = Array.from({ length: 100 }, (_, i) => {
    const ph = i % 20;
    const mid = ph <= 10 ? 90 + ph * 2 : 110 - (ph - 10) * 2;
    return bar(dayN(i), mid, mid + 0.5, mid - 0.5, mid);
  });
  const r = LV.priceLevels({ series: bars });
  assert.equal(r.status, 'ok');
  assert.ok(r.resistance.length >= 1 && r.support.length >= 1);
  assert.ok(Math.abs(r.resistance[0].price - 110.5) < 1, `resistance ${r.resistance[0].price}`);
  assert.ok(Math.abs(r.support[0].price - 89.5) < 1, `support ${r.support[0].price}`);
  assert.ok(r.resistance[0].touches >= 3);
  /* Above every swing high: no resistance, stated as none. */
  const up = [
    ...bars,
    ...Array.from({ length: 12 }, (_, k) =>
      bar(dayN(100 + k), 120 + k, 120.5 + k, 119.5 + k, 120 + k),
    ),
  ];
  assert.equal(LV.priceLevels({ series: up }).resistance.length, 0);
});

test('price levels are unavailable for closes-only or short histories', () => {
  const closes = Array.from({ length: 80 }, (_, i) => ({ date: dayN(i), close: 100 + i }));
  assert.equal(LV.priceLevels({ series: closes }).status, 'unavailable');
  assert.match(LV.priceLevels({ series: closes }).reason, /closing prices only/);
  const short = Array.from({ length: 30 }, (_, i) => bar(dayN(i), 100, 101, 99, 100));
  assert.match(LV.priceLevels({ series: short }).reason, /at least 60 daily bars/);
  /* The NVDA fixture: real OHLC, levels above and none below the last close. */
  const nv = LV.priceLevels(Fx.fixtureByKey('nvda-technical').build().panels.technical);
  assert.equal(nv.status, 'ok');
  assert.equal(nv.support.length, 0);
  assert.ok(nv.resistance.every((l) => l.price > nv.close));
});

test('no model or provider request was made', () => {
  assert.equal(llmRequests.length, 0);
});
