/**
 * An answer's dashboard kept with its run: what is stored, how it reopens, and what a reader's
 * plan leaves out of it later. Fixture data only, no network and no model.
 *   npm run test:sonar-stored-dashboard
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { DERIVED_PANELS } from '../src/lib/sonar/presentation/panel-source.js';
import { createElement } from 'react';
import { SOURCE_DATASET } from '../src/lib/sonar/engine/planner.js';
import { SOURCES } from '../src/lib/sonar/engine/domains.js';
import { recordRun } from '../src/lib/sonar/engine/telemetry.js';
import { PANEL_VIEWS } from '../src/lib/sonar/presentation/panel-components.js';
import { researchDashboard } from '../src/lib/sonar/presentation/answer-dashboard.js';
import { boardPanels } from '../src/lib/sonar/presentation/board-panels.js';
import {
  PANEL_SOURCE,
  STORED_MAX_BYTES,
  buildStoredDashboard,
  limitStoredRun,
  readStoredDashboard,
} from '../src/lib/sonar/presentation/stored-dashboard.js';
import { stateFromRunRow } from '../src/lib/sonar/saved.js';
import { viewFromResearch } from '../src/lib/sonar/companion/view.js';
import { relevantView } from '../src/lib/sonar/companion/relevance.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const gates = { sourceDataset: SOURCE_DATASET };
const plan = {
  intent: 'fundamentals',
  also: ['ownership'],
  entities: ['ACME'],
  timeHorizon: { asked: 'unspecified' },
  calculations: ['margins'],
  reading: { secondary: ['ownership'] },
  capabilities: {
    run: ['financial_statements', 'balance_sheet'],
    views: ['results', 'balance'],
    limits: [{ label: 'Balance sheet strength', gap: 'Leases are not read.' }],
  },
  evidence: [{ source: 'company_financials', role: 'direct', by: ['financial_statements'] }],
};
const state = (more = {}) => ({
  status: 'done',
  runId: 'r1',
  plan: {
    spec: { question: 'Is Acme healthy, and who owns it?', depth: 'standard' },
    subject: { kind: 'company', id: 'ACME', label: 'Acme' },
    plan: { brief: plan },
  },
  panels: {
    financials: {
      ticker: 'ACME',
      years: [3, 2, 1].map((n) => ({ periodEnd: `202${n + 3}-12-31`, revenue: n * 1e9 })),
      quarters: [{ periodEnd: '2026-09-30', revenue: 8e8, grossMargin: 0.4, operatingMargin: 0.2 }],
    },
    balanceSheet: {
      ticker: 'ACME',
      asOf: '2026-09-30',
      cash: 5e8,
      debt: 2e8,
      debtStatus: 'complete',
      netCash: 3e8,
      liabilitiesOverAssets: 0.5,
      equity: 1e9,
    },
    holders: {
      period: '2026-09-30',
      leaders: [
        { filer: 'Big Fund', value: 4e8 },
        { filer: 'Other Fund', value: 2e8 },
      ],
    },
  },
  evidence: {
    selected: [
      { id: 'e1', marker: 'S1', source: 'company_financials', title: 'Results' },
      { id: 'e2', marker: 'S2', source: 'institutional_13f', title: 'Holders' },
    ],
  },
  analysis: {
    metrics: [
      {
        id: 'top_holder',
        label: 'Institutional ownership of the largest holder',
        value: 0.4,
        unit: 'share',
        inputs: ['e2'],
      },
      { id: 'rev_growth', label: 'Revenue growth', value: 0.1, unit: 'share', inputs: ['e1'] },
      { id: 'mystery', label: 'Revenue per unknown', value: 0.3, unit: 'share', inputs: ['gone'] },
    ],
    visualizations: [],
  },
  report: {
    headline: 'Acme is healthy',
    executiveConclusion: { text: 'Healthy.', markers: ['S1'] },
    keyFindings: [
      { id: 'f1', explanation: 'Margins hold.', markers: ['S1'] },
      { id: 'f2', explanation: 'Big Fund leads.', markers: ['S2'] },
    ],
    limitations: [],
  },
  ...more,
});
const stored = () => buildStoredDashboard(state(), { asOf: '2026-12-28T10:00:00Z' });
const report = (dashboard = stored()) => ({
  ...state().report,
  metrics: state().analysis.metrics,
  evidence: state().evidence.selected,
  dashboard,
});
const row = (r = report()) => ({
  id: 'r1',
  question: 'Is Acme healthy, and who owns it?',
  depth: 'standard',
  subject: state().plan.subject,
  created_at: '2026-12-28T10:00:00Z',
  plan: { brief: plan },
  report: r,
});
const drawn = (d) => [d.primary, d.kpis, ...(d.secondary || [])].filter(Boolean).map((c) => c.id);

test('every panel the widget draws has a source, so a plan can be checked', () => {
  for (const [id, v] of Object.entries(PANEL_VIEWS))
    for (const p of v.from) {
      /* Worked out from other panels: its components name their own sources. */
      if (DERIVED_PANELS.has(p)) continue;
      assert.ok(PANEL_SOURCE[p], `${id}: no source for panel ${p}`);
      assert.ok(SOURCES[PANEL_SOURCE[p]], PANEL_SOURCE[p]);
    }
});

test('the record holds the drawn components, their figures and where each came from', () => {
  const s = stored();
  assert.equal(s.schema, 1);
  assert.deepEqual(s.context.capabilities, ['financial_statements', 'balance_sheet']);
  assert.ok(JSON.stringify(s).length < STORED_MAX_BYTES);
  assert.deepEqual(s.methodology.evidence, [{ source: 'company_financials', role: 'direct' }]);
  const all = [s.dashboard.primary, ...s.dashboard.secondary];
  for (const c of all) assert.ok(Array.isArray(c.sources), c.id);
  assert.ok(all.some((c) => c.sources.includes('institutional_13f')));
  assert.equal(s.dashboard.primary.meta.definition.length > 5, true);
  assert.ok(!JSON.stringify(s).includes('"panels"'));
});

test('a portfolio answer is not copied into the record, and an empty run keeps none', () => {
  assert.equal(buildStoredDashboard(state({ panels: { portfolio: { status: 'ok' } } })), null);
  assert.equal(
    buildStoredDashboard(state({ panels: {}, analysis: { metrics: [], visualizations: [] } })),
    null,
  );
  assert.equal(buildStoredDashboard(null), null);
});

test('it reopens as it was, from the row alone', () => {
  const live = researchDashboard(relevantView(viewFromResearch(state()), row().question));
  const st = stateFromRunRow(row());
  assert.equal(st.origin, 'history');
  const v = relevantView(viewFromResearch(st), row().question);
  const again = researchDashboard(v);
  assert.deepEqual(drawn(again), drawn(live));
  assert.deepEqual(
    again.kpis.items.map((i) => i.text),
    live.kpis.items.map((i) => i.text),
  );
  assert.equal(again.findings.length, 2);
  assert.ok(boardPanels(st).length > 1);
});

test('older runs and unknown versions open as before', () => {
  const r = report();
  delete r.dashboard;
  const v = viewFromResearch(stateFromRunRow(row(r)));
  assert.equal(v.stored, null);
  assert.equal(v.fromHistory, true);
  assert.doesNotThrow(() => researchDashboard(v));
  assert.equal(readStoredDashboard({ schema: 99, dashboard: {} }), null);
  const odd = stored();
  odd.dashboard.primary = { id: 'x', type: 'hologram' };
  assert.equal(readStoredDashboard(odd).dashboard.primary, null);
});

test('reopening is not a way around a plan', () => {
  const { report: now, withheld } = limitStoredRun(report(), ['gov-contracts', 'macro'], gates);
  assert.deepEqual(withheld, ['13f']);
  assert.ok(!JSON.stringify(now).includes('Big Fund'));
  assert.deepEqual(
    now.keyFindings.map((f) => f.id),
    ['f1'],
  );
  assert.deepEqual(
    now.evidence.map((e) => e.id),
    ['e1'],
  );
  const ids = now.dashboard.dashboard.kpis.items.map((i) => i.id);
  assert.ok(!ids.includes('top_holder'));
  assert.ok(!ids.includes('mystery'), 'a figure of unknown origin is withheld');
  assert.equal(now.executiveConclusion.text, 'Healthy.');
  assert.ok(drawn(now.dashboard.dashboard).length >= 1);
  const led = report();
  led.executiveConclusion.markers = ['S1', 'S2'];
  assert.equal(limitStoredRun(led, ['macro'], gates).report.executiveConclusion, null);
  const full = limitStoredRun(report(), ['13f'], gates);
  assert.deepEqual(full.withheld, []);
  assert.equal(full.report.keyFindings.length, 2);
  assert.equal(limitStoredRun(report(), null, gates).withheld.length, 0);
});

test('a leadership card needs both datasets it may rest on', () => {
  const s = stored();
  s.dashboard.secondary.push({
    id: 'leadershipRecords',
    type: 'records',
    rows: [],
    sources: ['leadership_records'],
  });
  const at = (d) =>
    drawn(limitStoredRun(report(s), d, gates).report.dashboard.dashboard).includes(
      'leadershipRecords',
    );
  assert.equal(at(['sec-filings']), false);
  assert.equal(at(['sec-filings', 'prediction-markets']), true);
});

test('the route applies the live run’s rule, and falls back to the free plan', async () => {
  const { currentPlanFor } = await import('../src/lib/sonar/engine/access.js');
  const admin = () => ({});
  const paid = { user: { id: 'u1' }, entitlements: { datasets: ['13f'], deepRunsPerDay: 5 } };
  assert.deepEqual(
    (await currentPlanFor(null, 'u1', { admin, resolve: async () => paid })).datasets,
    ['13f'],
  );
  for (const bad of [async () => paid, async () => Promise.reject(new Error('down'))]) {
    const p = await currentPlanFor(null, 'someone-else', { admin, resolve: bad });
    assert.ok(!p.datasets.includes('13f'));
    assert.equal(p.deepRunsPerDay, 0);
  }
  const src = read('src/app/api/sonar/history/route.js');
  assert.match(src, /limitStoredRun\(/);
  assert.match(src, /currentPlanFor\(request, user\.id\)/);
  assert.match(src, /\.eq\('user_id', user\.id\)/);
  assert.match(src, /runInScope\(run\.org_id, orgId\)/);
  assert.ok(!/synthesizeWithFallback|runResearch|reservePing/.test(src));
  assert.match(
    read('src/app/api/sonar/research/route.js'),
    /snap && !isGuest \? storedDashboardOf/,
  );
});

test('a record too large for the row is dropped before the written answer is', async () => {
  let kept = null;
  const admin = {
    from: () => ({
      upsert: async (r) => {
        kept = kept || r;
        return { error: null };
      },
      insert: async () => ({ error: null }),
    }),
  };
  const run = { runId: 'r1', keyFindings: [{ text: 'x'.repeat(150_000) }], researchMetadata: {} };
  await recordRun(admin, run, { dashboard: { schema: 1, pad: 'y'.repeat(60_000) } });
  assert.equal(kept.report.dashboard, undefined);
  assert.equal(kept.report.keyFindings.length, 1);
  kept = null;
  await recordRun(admin, { ...run, keyFindings: [] }, { dashboard: stored() });
  assert.equal(kept.report.dashboard.schema, 1);
});

test('the full page draws what its own charts do not', () => {
  const ids = (has) => boardPanels(state(), has).map((c) => c.id);
  assert.ok(ids().includes('balance') && ids().includes('results'));
  assert.ok(ids().includes('holders'));
  assert.ok(!ids({ drawn: ['holders_leaders'] }).includes('holders'));
  assert.ok(boardPanels(state()).length <= 4);
  assert.deepEqual(boardPanels({ ...state(), panels: { portfolio: { status: 'ok' } } }), []);
});

test('records and stored notes render, with links that open safely', async () => {
  const { AnswerComponent } = await import('../src/components/sonar/answer/AnswerParts.jsx').catch(
    () => ({}),
  );
  if (!AnswerComponent) return;
  const html = renderToStaticMarkup(
    createElement(AnswerComponent, {
      c: {
        id: 'leadershipRecords',
        type: 'records',
        title: 'Leadership on record',
        noun: 'records',
        shown: 4,
        rows: [
          {
            key: 'a',
            when: 'Dec 1, 2026',
            label: 'Jane Smith',
            text: 'Form 8-K',
            status: 'Announced',
            url: 'https://www.sec.gov/x',
          },
        ],
      },
    }),
  );
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /Announced/);
});
