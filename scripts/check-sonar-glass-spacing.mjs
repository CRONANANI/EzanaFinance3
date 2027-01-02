/**
 * Sonar glass cards, spacing and Desk Summary composition (Dec 1 2026). Pins the one external
 * card gap, the translucent white-outline card material and its accessibility fallbacks, the
 * Desk Summary layout (evidence top-right under the actions, takeaways in the summary, no
 * separators), the Read As lines above the KPI row, and the chart space refinements.
 * Deterministic, no network, no model calls.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-glass-spacing.mjs
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SC = await import('../src/lib/sonar/dashboard/screen-charts.js');
const M = await import('../src/lib/charts/bubble-scatter-model.js');
const Fx = await import('../src/lib/sonar/dashboard/fixtures.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

const TOKENS = read('src/components/sonar/sonar-tokens.css');
const COLORS = read('src/components/sonar/sonar-card-colors.css');
const BOARD = read('src/components/sonar/research/research-board.css');
const DESK_CSS = read('src/components/sonar/sonar-desk-summary.css');
const DESK = read('src/components/sonar/SonarDeskSummary.jsx');

/* ── 1. one external card gap ──────────────────────────────────────────── */

test('one research card gap (10px) drives every card-to-card gap, at every width', () => {
  assert.match(TOKENS, /--sonar-research-card-gap: 10px;/);
  assert.match(TOKENS, /--sonar-gap: var\(--sonar-research-card-gap\);/);
  assert.match(TOKENS, /--sonar-section-gap: var\(--sonar-research-card-gap\);/);
  /* Phones keep the same external gap; only the inner dense gap and padding tighten. */
  assert.match(TOKENS, /--sonar-gap: var\(--sonar-research-card-gap, 10px\);/);
  assert.doesNotMatch(strip(TOKENS), /--sonar-gap: 8px/);
  /* The board column and the screen rows read it. */
  assert.match(BOARD, /\.srb \{[^}]*gap: var\(--sonar-research-card-gap, 10px\);/);
  const ssd = read('src/components/sonar/research/screen-dashboard.css');
  for (const sel of ['.ssd {', '.ssd-row {', '.ssd-col {'])
    assert.match(
      ssd.slice(ssd.indexOf(sel), ssd.indexOf('}', ssd.indexOf(sel))),
      /gap: var\(--sonar-research-card-gap, 10px\)/,
      sel,
    );
  for (const f of [
    'src/components/sonar/research/correlation-dashboard.css',
    'src/components/sonar/research/ownership-report.css',
    'src/components/sonar/charts/sonar-research-library.css',
  ])
    assert.match(read(f), /gap: var\(--sonar-research-card-gap, 10px\)/, f);
});

test('board children carry no margins that would compound the gap', () => {
  assert.match(
    BOARD,
    /\.srb > :is\(\.srb-readas, \.srb-kpi-row, \.srb-suggest, \.sdash-inspector, \.sfu, \.srb-block\) \{\s*margin-top: 0;\s*margin-bottom: 0;/,
  );
  /* Dec 31 2026: a Sonar board uses the app's rhythm, 40px between rows and 24px side by side. */
  const white = read('src/components/sonar/sonar-white.css');
  /* Jan 2 2027: the values are in the one shell every answer uses. */
  assert.match(
    read('src/components/sonar/sonar-shell.css'),
    /--sonar-row-gap: 40px;\s*--sonar-col-gap: 24px;/,
  );
  assert.match(white, /--sonar-research-card-gap: var\(--sonar-col-gap\);/);
  assert.match(BOARD, /\.srb \.srb-cell \{\s*gap: var\(--sonar-research-card-gap, 10px\);/);
});

/* ── 2. card material ──────────────────────────────────────────────────── */

test('the research card material: the reference board 5% emerald veil, no grey, no frame', () => {
  /* Noah's reference (Dec 1 2026): the company-research board, whose cards are --san-card. */
  const decl = (name) => COLORS.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();
  const veil = 'color-mix(in srgb, var(--emerald) 5%, transparent)';
  assert.equal(decl('--sonar-card-surface'), veil);
  assert.equal(decl('--sonar-inset-surface'), veil);
  assert.match(
    read('src/components/sonar/sonar-answer-frame.css'),
    /--san-card: color-mix\(in srgb, var\(--san-emerald\) 5%, transparent\);/,
  );
  assert.equal(decl('--sonar-card-outline'), 'transparent');
  assert.equal(decl('--sonar-card-shadow'), 'none');
  assert.equal(decl('--sonar-card-blur'), 'none');
  assert.equal(decl('--sonar-radius'), 'var(--radius-lg)');
  assert.doesNotMatch(decl('--sonar-card-surface'), /15, 21, 28|#0f151c/, 'not the grey card');
  /* The opaque card stays for everything that needs a solid surface (--card-bg). */
  assert.match(COLORS, /--card-bg: var\(--sonar-card\);/);
  assert.ok(!/:root/.test(strip(COLORS)), 'scoped, never :root');
});

test('fallbacks: reduced transparency, more contrast, forced colours, small screens', () => {
  const css = strip(COLORS);
  const block = (q) => css.slice(css.indexOf(q), css.indexOf('}\n}', css.indexOf(q)));
  const rt = block('@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)');
  assert.match(rt, /--sonar-card-surface: var\(--sonar-card\);/);
  assert.match(rt, /--sonar-inset-surface: var\(--sonar-inset\);/);
  assert.match(rt, /--sonar-card-outline: var\(--sonar-frame\);/);
  const fc = block('@media (forced-colors: active)');
  assert.match(fc, /--sonar-card-outline: CanvasText;/);
  assert.match(BOARD, /@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none;/);
});

test('every top-level card family wears the material; a card inside a card does not', () => {
  const top = BOARD.indexOf(
    '.force-dark-theme .srb :is(.srb-card, .ssd-card, .vsn-card, .srl, .sds',
  );
  assert.ok(top > 0, 'one rule for every family');
  const rule = BOARD.slice(top, BOARD.indexOf('}', top));
  assert.match(rule, /\.sdash-inspector/);
  assert.match(rule, /\.srb > \.srb-block/);
  assert.match(rule, /\.srb \.sfu/);
  assert.match(rule, /border: 1px solid var\(--sonar-card-outline/);
  assert.match(rule, /background: var\(--sonar-card-surface/);
  assert.match(rule, /box-shadow: var\(--sonar-card-shadow/);
  assert.match(rule, /backdrop-filter: var\(--sonar-card-blur/);
  const nested = BOARD.slice(
    BOARD.indexOf(':is(.srb-card, .ssd-card, .vsn-card, .srl, .sds, .srb-block)'),
  );
  assert.match(nested.slice(0, 400), /border-color: transparent;[\s\S]*backdrop-filter: none;/);
  /* No new dependency for the look: Manrope and its font package are not installed, and the
     component's GSAP animations are not used by Sonar (GSAP itself predates this change). */
  const pkg = JSON.parse(read('package.json'));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  assert.ok(!('@fontsource-variable/manrope' in deps));
  for (const f of [
    'src/components/sonar/research/research-board.css',
    'src/components/sonar/sonar-card-colors.css',
    'src/components/sonar/sonar-desk-summary.css',
  ])
    assert.doesNotMatch(read(f), /Manrope/, f);
  for (const f of [
    'src/components/sonar/SonarDeskSummary.jsx',
    'src/components/sonar/research/ScreenDashboard.jsx',
    'src/components/sonar/charts/SonarBubbleScatter.jsx',
  ])
    assert.doesNotMatch(read(f), /from ['"]gsap|@gsap\/react/, f);
});

test('the Desk Summary wears the white outline; emerald stays in its header, not a frame', () => {
  assert.doesNotMatch(strip(DESK_CSS), /var\(--role-answer-frame/);
  assert.match(
    DESK_CSS,
    /\.sds \{[^}]*border: 1px solid var\(--sonar-card-outline, transparent\);/,
  );
  assert.match(DESK_CSS, /\.sds \.sds-tile \{[^}]*var\(--role-answer-tint/);
  assert.match(DESK_CSS, /\.sds \.sds-eyebrow \{[^}]*var\(--role-answer-ink/);
});

/* ── 3. Desk Summary composition ───────────────────────────────────────── */

test('Desk Summary is full width: no evidence column; evidence opens from the footer', () => {
  /* Dec 13 2026 (universal Desk Summary): the minmax(260px, 32%) evidence column is gone. */
  const at = (s) => DESK.indexOf(s);
  assert.ok(at('className="sds-head"') < at('className="sds-actions"'));
  assert.ok(at('className="sds-actions"') < at('className="sds-main"'));
  /* Jan 2 2027: the takeaways are a card beside the charts (KeyPoints.jsx). */
  assert.ok(at('className="sds-main"') < at('className="sds-foot"'));
  assert.ok(at('className="sds-foot"') < at('className="sds-evpanel"'));
  assert.equal(
    (DESK.match(/<SourceList /g) || []).length,
    1,
    'the evidence list is not duplicated',
  );
  assert.doesNotMatch(DESK, /sds-side/);
  assert.doesNotMatch(DESK_CSS, /minmax\(260px, 32%\)|minmax\(230px, 38%\)|sds-side/);
  assert.match(DESK_CSS, /'head actions'\s*'main main'\s*'foot foot'\s*'panel panel';/);
  assert.match(DESK_CSS, /\.sds \.sds-body \{[^}]*align-items: start;/);
});

test('no separators around Key takeaways; unrelated table dividers untouched', () => {
  assert.match(DESK_CSS, /\.sds \.sds-card \{[^}]*box-shadow: none;/);
  assert.doesNotMatch(DESK_CSS, /\.sds \.sds-takeaways li \{[^}]*box-shadow/);
  assert.doesNotMatch(DESK_CSS, /\.sds \.sds-takeaways li:last-child/);
  /* The matches table keeps its row rules. */
  assert.match(
    read('src/components/sonar/research/screen-dashboard.css'),
    /border-bottom|box-shadow: inset 0 -1px/,
  );
});

test('the two Read As lines stay visible, above the KPI row, with Edit', () => {
  const jsx = read('src/components/sonar/research/ResearchBoard.jsx');
  const ra = jsx.indexOf('className="srb-readas"');
  assert.ok(ra > 0 && ra < jsx.indexOf('className="srb-kpi-row"'));
  assert.match(jsx, /srb-readas-note/);
  assert.match(jsx, /srb-readas-edit/);
  assert.doesNotMatch(strip(BOARD), /\.srb-readas \{[^}]*display: none/);
});

/* ── 4. chart space ────────────────────────────────────────────────────── */

test('scatter: the key moves under the plot, so the top pad becomes plot area', () => {
  const sbs = read('src/components/sonar/charts/SonarBubbleScatter.jsx');
  assert.match(sbs, /keyBelow = true,/);
  assert.match(
    sbs,
    /const KEY_TRIM = \{ wide: \{ t: 34, h: 36 \}, compact: \{ t: 30, h: 34 \} \};/,
  );
  const pts = [
    { label: 'A', x: 30, y: 2, z: 200 },
    { label: 'B', x: 60, y: 5, z: 20 },
    { label: 'C', x: 40, y: -3, z: 2 },
  ];
  const m = M.bubbleScatterModel(pts, { frame: M.BUBBLE_FRAMES.wide, zLabel: 'Revenue' });
  assert.ok(m.sizeKeyCompact.length >= 1);
  assert.ok(m.sizeKeyCompact[0].value < m.sizeKey[0].value, 'the compact key uses smaller values');
  assert.ok(m.sizeKeyCompact.every((k) => k.r > 0 && k.r < M.BUBBLE_FRAMES.wide.MAX_R));
  /* Echo's frame is unchanged. */
  assert.deepEqual(M.BUBBLE_FRAMES.wide.PAD, { l: 92, r: 28, t: 100, b: 62 });
});

test('screen layout: the scatter estimate follows the trimmed frame; a shorter column grows', () => {
  const st = Fx.fixtureByKey('live-semis-screen').build();
  const detail = (st.composition?.analyses || []).find((a) => a.screenDetail)?.screenDetail;
  const cards = SC.screenLayoutCards(SC.screenBlueprint(detail), detail);
  const sc = cards.find((c) => c.id === 'scatter');
  assert.ok(sc && sc.h < 64 + Math.round(670 * (520 / 680)) + 60, 'shorter than the Echo frame');
  const jsx = read('src/components/sonar/research/ScreenDashboard.jsx');
  assert.match(
    jsx,
    /function PairRow\(\{ primary, renderColumn, renderPrimary, columnGrows = false \}\)/,
  );
  assert.match(jsx, /Math\.round\(pb \* 0\.35\)/);
  assert.match(jsx, /function FlowsChart\(\{ f, growPx = 0 \}\)/);
  assert.match(jsx, /LAYOUT_ROW \+ Math\.min\(6, /);
});

test('no model or network calls', () => {
  assert.equal(llmRequests.length, 0);
});

test('no opaque grey surface left on a Sonar card: every inset reads the veil', () => {
  for (const f of [
    'src/components/sonar/research/research-board.css',
    'src/components/sonar/research/screen-dashboard.css',
    'src/components/sonar/sonar-desk-summary.css',
    'src/components/sonar/sonar-follow-up.css',
  ])
    assert.doesNotMatch(strip(read(f)), /var\(--sonar-inset[,)]/, f);
  assert.match(
    read('src/components/sonar/sonar-answer-query-bar.css'),
    /background: var\(--sonar-card-surface, var\(--san-panel/,
  );
});
