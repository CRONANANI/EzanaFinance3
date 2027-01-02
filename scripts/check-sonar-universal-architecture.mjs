/**
 * Sonar universal response architecture (P1, Nov 30 2026): the screen record, the screening
 * blueprint (KPI quartet, margin bars, holder flows, scatter, funnel, checks, follow-ups),
 * the composition payload carrying it, the universal three-control shell, and the board
 * wiring. Fixture rows use synthetic tickers (AAA...), never market data.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-universal-architecture.mjs
 *
 * Deterministic: no network, no model call.
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SD = await import('../src/lib/sonar/composer/screen-detail.js');
const SC = await import('../src/lib/sonar/dashboard/screen-charts.js');
const FU = await import('../src/lib/sonar/composer/fulfillment.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const CONDS = [
  { id: 'margin', metric: 'margin', label: 'Operating margin', op: '>', value: 0.25 },
  {
    id: 'institutional_breadth_change',
    metric: 'institutional_breadth_change',
    label: 'Change in 13F managers (comparable filers, QoQ)',
    op: '>',
    value: 0,
  },
];
const v = (m, mp, now, prior, opened, closed, rev, fy) => ({
  operating_margin: m,
  operating_margin_prior: mp,
  margin_change: m != null && mp != null ? m - mp : null,
  holders13f_now: now,
  holders13f_prior: prior,
  holders13f_change: now != null && prior != null ? now - prior : null,
  holders13f_opened: opened,
  holders13f_closed: closed,
  revenue: rev,
  fiscalYearEnd: fy,
});
const VALUES = {
  AAA: v(0.6, 0.3, 120, 100, 30, 10, 5e9, '2026-06-30'),
  BBB: v(0.3, 0.32, 55, 50, 9, 4, 2e9, '2025-12-31'),
  CCC: v(0.4, 0.35, 80, 90, 5, 15, 8e9, '2025-11-02'),
  DDD: v(0.1, 0.12, null, null, null, null, 1e9, '2025-12-31'),
  EEE: v(0.5, null, null, null, null, null, 3e9, '2026-03-31'),
};
const MATRIX = [
  { ticker: 'AAA', cells: { margin: 'pass', institutional_breadth_change: 'pass' } },
  { ticker: 'BBB', cells: { margin: 'pass', institutional_breadth_change: 'pass' } },
  { ticker: 'CCC', cells: { margin: 'pass', institutional_breadth_change: 'fail' } },
  { ticker: 'DDD', cells: { margin: 'fail', institutional_breadth_change: 'unknown' } },
  { ticker: 'EEE', cells: { margin: 'pass', institutional_breadth_change: 'unknown' } },
];
const FUNNEL = [
  { step: 'universe', label: 'Semiconductors (SIC 3674)', count: 12 },
  { step: 'filings', label: 'With filed annual revenue', count: 10 },
  { step: 'filter:margin', label: 'Operating margin above 25%', count: 4 },
  { step: 'filter:institutional_breadth_change', label: 'Rising 13F managers', count: 2 },
];
const detail = () =>
  SD.buildScreenDetail({
    matrix: MATRIX,
    conditions: CONDS,
    values: VALUES,
    matchOrder: ['AAA', 'BBB'],
    funnel: FUNNEL,
    universeLabel: 'Semiconductors (SIC 3674)',
    period13f: '2026-09-30',
    prior13f: '2026-06-30',
    comparable13f: 1500,
    marginAboveRevenue: ['ZZZ'],
    noFilings: ['YYY', 'XXX'],
    coverage: { status: 'complete', eligibleUniverse: 12, evaluatedCount: 10, unchecked: 0 },
  });

test('screen record: matches in screen order, near misses failed exactly one condition', () => {
  const d = detail();
  assert.deepEqual(
    d.matches.map((r) => r.ticker),
    ['AAA', 'BBB'],
  );
  assert.deepEqual(
    d.nearMisses.map((r) => [r.ticker, r.failedOn]),
    [['CCC', 'institutional_breadth_change']],
    'an unknown cell is never a near miss (EEE), a failed margin is not either (DDD)',
  );
  assert.equal(d.matches[0].holders_now, 120);
  assert.equal(d.matches[1].operating_margin_prior, 0.32);
  assert.equal(d.periods.fiscalYearFrom, '2025-11-02');
  assert.equal(d.periods.fiscalYearTo, '2026-06-30');
  assert.equal(d.comparableFilers, 1500);
  assert.deepEqual(d.flags.marginAboveRevenue, ['ZZZ']);
});

test('blueprint: KPI quartet from the record only', () => {
  const k = SC.screenKpis(detail());
  assert.equal(k.length, 4);
  assert.equal(k[0].value, '2 of 10');
  assert.equal(k[1].label, 'Median operating margin');
  assert.equal(k[1].value, '45.0%');
  assert.equal(k[2].value, '+13', 'median of +20 and +5, rounded');
  assert.equal(k[2].sub, 'Q2 2026 to Q3 2026, comparable filers');
  assert.equal(k[3].value, '1,500');
});

test('blueprint: margin bars, flows, scatter, funnel, checks', () => {
  const bp = SC.screenBlueprint(detail());
  assert.equal(bp.margin.ok, true);
  assert.deepEqual(
    bp.margin.rows.map((r) => [r.ticker, r.match]),
    [
      ['AAA', true],
      ['CCC', false],
      ['BBB', true],
    ],
  );
  assert.equal(bp.margin.threshold, 0.25);
  assert.equal(bp.margin.rows[0].prior, 0.3);
  assert.equal(bp.flows.ok, true);
  assert.deepEqual(
    bp.flows.rows.map((r) => [r.ticker, r.opened, r.closed, r.net]),
    [
      ['AAA', 30, 10, 20],
      ['BBB', 9, 4, 5],
      ['CCC', 5, 15, -10],
    ],
  );
  assert.equal(bp.scatter.ok, true);
  assert.equal(bp.scatter.points.find((p) => p.ticker === 'AAA').y, 0.2);
  assert.equal(bp.funnel.steps[3].count, 2);
  const ids = bp.checks.map((c) => c.id);
  assert.deepEqual(ids, ['margin-def', 'breadth-def', 'comparable', 'cusip', 'margin-integrity']);
  assert.equal(bp.checks.at(-1).status, 'warn');
  assert.match(bp.checks[2].label, /1,500 managers filed for both Q2 2026 and Q3 2026/);
  assert.deepEqual(bp.missing, []);
});

test('blueprint: a chart without its inputs says why, never draws other data', () => {
  const d = detail();
  for (const r of [...d.matches, ...d.nearMisses]) r.opened = null;
  const bp = SC.screenBlueprint(d);
  assert.equal(bp.flows.ok, false);
  /* Nov 30 2026: the flows card states the gap in place (a breadth screen always shows the
     card), so it is not repeated in the list under the grid. */
  assert.match(bp.flows.reason, /not returned/);
  assert.deepEqual(
    bp.missing.map((m) => m.part),
    [],
  );
  /* A margin-only screen has no breadth KPI or scatter, and does not report them missing. */
  const only = SD.buildScreenDetail({
    matrix: MATRIX.map((m) => ({ ...m, cells: { margin: m.cells.margin } })),
    conditions: [CONDS[0]],
    values: VALUES,
    matchOrder: ['AAA', 'CCC', 'BBB', 'EEE'],
    funnel: FUNNEL.slice(0, 3),
  });
  const b2 = SC.screenBlueprint(only);
  assert.equal(b2.scatter.ok, false);
  assert.ok(!b2.missing.some((m) => m.part === 'scatter'));
  assert.ok(b2.kpis.every((t) => !/13F/.test(t.label)));
});

test('blueprint: follow-ups name the screen companies, no model call', () => {
  const d = detail();
  d.matches[0].name = 'Alpha Corp';
  const f = SC.screenFollowUps(d).map((x) => x.q);
  assert.equal(f[0], 'Rank all 3 by change in 13F managers');
  assert.match(f[1], /^Compare Alpha Corp and BBB operating margins/);
  assert.ok(f.some((q) => /government contracts/.test(q)));
});

test('payload: the composition event carries the screen record, capped', () => {
  const big = detail();
  big.matches = Array.from({ length: 40 }, (_, i) => ({ ...big.matches[0], ticker: `T${i}` }));
  const out = FU.clientComposition(
    {
      results: [
        {
          key: 'financial-screen',
          capability: 'financial-screen',
          status: 'done',
          screenDetail: big,
          table: [],
          columns: [],
        },
      ],
    },
    { state: 'complete', label: 'Complete', objectives: [] },
  );
  const a = out.analyses.find((x) => x.capability === 'financial-screen');
  assert.ok(a, 'the analysis is in the payload');
  assert.equal(a.screenDetail.matches.length, 30);
  assert.equal(a.screenDetail.comparableFilers, 1500);
});

test('server: runScreen returns the record, flags (never drops) margins above 100%, keeps flows', () => {
  const s = read('src/lib/sonar/composer/analytics-server.js');
  assert.match(s, /screenDetail: buildScreenDetail\(/);
  assert.match(s, /operating_margin > 1\)\s*marginAboveRevenue\.push/);
  assert.doesNotMatch(
    s,
    /values\[u\.ticker\]\.operating_margin = null/,
    'the filed margin is kept',
  );
  assert.match(s, /opened: r\.newManagers \?\? null/);
  assert.match(s, /comparable: ranked\.coverage\?\.comparable \?\? null/);
});

test('shell: the three header controls are on every answer, with honest empty states', () => {
  const t = read('src/components/sonar/SonarToolsRow.jsx');
  const fn = t.slice(
    t.indexOf('export function workspaceTools'),
    t.indexOf('export function SonarToolsRow('),
  );
  assert.doesNotMatch(fn, /\.filter\(Boolean\)/, 'no control is dropped');
  for (const k of ["key: 'controls'", "key: 'sources'", "key: 'steps'"])
    assert.ok(fn.includes(k), k);
  assert.match(fn, /No source was cited in this answer\./);
  assert.match(fn, /Background only, not used in the answer/);
  for (const f of [
    'src/components/landing/SonarPingBoard.jsx',
    'src/components/sonar/research/ResearchBoard.jsx',
    'src/components/sonar/SonarSkeleton.jsx',
    'src/components/landing/SonarCountryBoard.jsx',
  ])
    assert.match(read(f), /workspaceTools\(/, `${f} uses the shared shell`);
});

test('board: screen quartet, Read as strip, screening dashboard in the composition', () => {
  const b = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(b, /screenKpis\(screenA\.screenDetail\)/);
  assert.match(b, /className="srb-readas"/);
  assert.match(b, /screenFollowUps\(screenA\.screenDetail\)/);
  const c = read('src/components/sonar/research/CompositionReport.jsx');
  assert.match(c, /<ScreenDashboard key=\{a\.key\} analysis=\{a\} \/>/);
  const d = read('src/components/sonar/research/ScreenDashboard.jsx');
  for (const title of [
    'Operating margin, latest fiscal year',
    'Who added and who left',
    'Margin against breadth',
    'How the screen narrowed',
    'Matches, key figures',
    'Screen checks',
    'Coverage and data gaps',
  ])
    assert.ok(d.includes(title), title);
  assert.doesNotMatch(d, /Math\.random/);
});

test('Desk Summary: one full-width column, evidence control in the footer', () => {
  /* Dec 13 2026 (universal Desk Summary): no right-hand evidence column on any viewport.
     The headline, summary and takeaways span the card; "Evidence & sources (N)" sits in the
     footer and opens the list on demand. */
  const d = read('src/components/sonar/SonarDeskSummary.jsx');
  assert.doesNotMatch(d, /useRailPlacement|is-rail-below|sds-side|<aside/);
  const main = d.slice(d.indexOf('className="sds-main"'), d.indexOf('className="sds-foot"'));
  /* Jan 2 2027, the owner's layout directive: what was found is a card beside the charts (KeyPoints.jsx), so the
     first chart is near the top of the page. */
  assert.ok(!/[Tt]akeaways\b.*map/.test(main), 'no list of takeaways in the summary');
  assert.match(
    read('src/components/sonar/research/ResearchBoard.jsx'),
    /<KeyPoints items=\{points\}/,
  );
  assert.ok(d.includes('Evidence &amp; sources'), 'compact evidence control');
  assert.ok(d.indexOf('className="sds-actions"') < d.indexOf('className="sds-main"'));
  const css = read('src/components/sonar/sonar-desk-summary.css');
  assert.match(
    css,
    /grid-template-areas:\s*'head actions'\s*'main main'\s*'foot foot'\s*'panel panel';/,
  );
  assert.doesNotMatch(css, /minmax\(260px, 32%\)/);
  /* The grid stays top-aligned: no stretch or min-height pads the answer column. */
  assert.match(css, /\.sds \.sds-body \{[^}]*align-items: start;/);
});

test('no model call was made', () => {
  assert.equal(llmRequests.length, 0);
});
