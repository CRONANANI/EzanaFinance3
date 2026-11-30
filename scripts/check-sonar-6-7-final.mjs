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

test('valuation cash flow and editor, and the technical price chart, are full width', () => {
  const src = read('src/lib/sonar/dashboard/valuation-parts.js');
  assert.match(src, /valuation_cashflow[\s\S]{0,400}wide: 12/);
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

test('no model or provider request was made', () => {
  assert.equal(llmRequests.length, 0);
});
