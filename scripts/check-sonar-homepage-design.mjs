/**
 * Sonar homepage design-system integration (Nov 30 2026). The homepage's chart and editorial
 * language as shared Sonar rules, without changing the homepage.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-homepage-design.mjs
 *
 * Deterministic: reads source files and pure modules only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { CHART } = await import('../src/lib/chart-theme.js');
const S = await import('../src/lib/sonar/chart-system.js');

test('the platform chart theme the homepage reads is unchanged', () => {
  assert.deepEqual(CHART, {
    tick: { fill: 'var(--text-muted)', fontSize: 11 },
    /* Dec 2 2026: axis label spacing, so the axes' first labels never crowd at the origin. */
    xTickMargin: 8,
    yTickMargin: 4,
    gridDash: '3 3',
    gridStroke: 'var(--border-secondary)',
    xAxisLine: { stroke: 'var(--border-primary)' },
    primaryStroke: 'var(--emerald)',
    primaryStrokeWidth: 2,
    secondaryStrokeWidth: 1.5,
    gradientFromOpacity: 0.25,
    gradientToOpacity: 0,
    animationDuration: 400,
    negativeStroke: 'var(--negative)',
    goldStroke: 'var(--gold-champagne)',
    benchmarkStroke: 'var(--text-secondary)',
    benchmarkDash: '2 4',
  });
  const home = read('src/components/home/PortfolioComparisonChart.jsx');
  assert.match(home, /strokeWidth=\{isLead \? 1\.75 : 1\.5\}/);
  assert.match(home, /fill=\{isLead \? 'url\(#bsCmpLeadFill\)' : 'transparent'\}/);
});

test('the Sonar chart system follows the homepage chart', () => {
  assert.equal(S.SONAR_CHART.gradientFromOpacity, 0.25);
  assert.equal(S.SONAR_CHART.gradientToOpacity, 0);
  assert.equal(S.SONAR_CHART.gridDash, '3 3');
  assert.equal(S.SONAR_CHART.leadStrokeWidth, 1.75);
  assert.equal(S.SONAR_CHART.seriesStrokeWidth, 1.5);
  assert.deepEqual(S.SONAR_CHART.activeDot, { r: 3, strokeWidth: 0 });
  assert.equal(S.SONAR_CHART.tick.fontSize, 11);
  assert.equal(S.leadColor('down'), S.SONAR_CHART.downStroke);
  assert.equal(S.leadColor('up'), S.SONAR_CHART.upStroke);
  assert.equal(S.toneOf(1, 0.5), 'down');
  assert.equal(S.formatSignedPct(1.234), '+1.23%');
  assert.equal(S.formatSignedPct(-0.4), '-0.40%');
  assert.equal(S.curveFor(12), 'linear', 'reported observations are not smoothed');
  assert.equal(S.curveFor(250), 'monotone');
});

test('series styles: lead by tone and filled, the rest distinct, references neutral', () => {
  const st = S.seriesStyles(
    [{ key: 'a', tone: 'lead' }, { key: 'b' }, { key: 'c' }, { key: 'm', tone: 'reference' }],
    { tone: 'down' },
  );
  assert.equal(st.a.color, S.SONAR_CHART.downStroke);
  assert.equal(st.a.fill, true);
  assert.equal(st.b.fill, false);
  assert.notEqual(st.b.color, st.c.color);
  assert.ok(![st.b.color, st.c.color].includes(st.a.color));
  assert.equal(st.m.dash, CHART.benchmarkDash);
  assert.equal(S.shouldFill({ seriesCount: 3, isLead: false }), false);
  assert.equal(S.shouldFill({ crossesZero: true }), false);
});

test('diverging scale: blue for negative, capped intensity, never colour alone', () => {
  assert.deepEqual(S.divergingCell(-0.5), { tone: 'neg', alpha: 35 });
  assert.equal(S.divergingCell(1).alpha, 70);
  assert.equal(S.divergingCell(null).tone, 'na');
  const css = read('src/components/sonar/research/correlation-dashboard.css');
  assert.match(css, /td\.is-neg \{\s*background: color-mix\(\s*in srgb,\s*var\(--sonar-series-4/);
  const jsx = read('src/components/sonar/research/CorrelationDashboard.jsx');
  assert.match(jsx, /divergingCell\(r\)/);
  assert.match(jsx, /v > 0 \? '\+' : ''/, 'cells print their sign');
});

test('tokens: series, chrome, tooltip, status and editorial layers exist', () => {
  const t = read('src/components/sonar/sonar-tokens.css');
  for (const v of [
    '--sonar-series-1',
    '--sonar-series-6',
    '--sonar-series-ref',
    '--sonar-grid',
    '--sonar-tip-bg',
    '--sonar-chip-up-bg',
    '--sonar-status-pass',
    '--sonar-status-warn',
    '--sonar-status-fail',
    '--sonar-status-info',
    '--sonar-status-pending',
    '--sonar-label-caps',
    '--sonar-body',
    '--sonar-rule',
  ])
    assert.ok(t.includes(`${v}:`), v);
  assert.match(t, /\.sonar-tip \{/);
  assert.match(t, /\.sonar-status\.is-warn/);
  assert.doesNotMatch(t, /#[0-9a-fA-F]{3,8}\b/, 'tokens only, no hex');
});

test('Sonar charts use the shared system', () => {
  const rc = read('src/components/sonar/adaptive/SonarResearchChart.jsx');
  assert.match(rc, /from '@\/lib\/sonar\/chart-system'/);
  assert.match(rc, /seriesStyles\(series/);
  assert.match(rc, /className="src-tip sonar-tip"/);
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(rb, /fillStops\(stroke\)/);
  assert.match(rb, /toneIcon\(/);
  const scss = read('src/components/sonar/research/screen-dashboard.css');
  assert.match(
    scss,
    /stroke: var\(--sonar-grid, var\(--border-secondary\)\);\s*stroke-dasharray: 3 3;/,
  );
  /* Dec 1 2026: check rows wear the canonical status chips (sonar-card-colors.css). */
  assert.match(scss, /\.ssd-check \{[^}]*var\(--chip-fg/);
});

test('Desk Summary and follow-ups use the For You editorial language', () => {
  const ds = read('src/components/sonar/sonar-desk-summary.css');
  assert.match(ds, /\.sds \.sds-headline \{[^}]*font-family: var\(--font-serif\);/);
  assert.match(ds, /\.sds \.sds-card \{[^}]*background: transparent;/);
  /* Dec 1 2026: Key takeaways flow on from the summary: no rule above the block, none
     between the items. */
  assert.doesNotMatch(ds, /\.sds \.sds-takeaways li \{[^}]*box-shadow/);
  assert.match(ds, /\.sds \.sds-card \{[^}]*box-shadow: none;/);
  const rb = read('src/components/sonar/research/research-board.css');
  assert.match(
    rb,
    /\.srb \.srb-suggest-q:hover > span:first-child \{\s*color: var\(--emerald-text\);/,
  );
});
