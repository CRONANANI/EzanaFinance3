/**
 * Sonar white identity (Dec 14 2026): the contract, checked from source.
 *   node --test scripts/check-sonar-white-theme.mjs
 *
 * Rendered measurements (gutters, metric heights, screenshots) come from the visual harness
 * (/dev/sonar-visual) and are recorded in docs/sonar/design/SONAR_WHITE_THEME.md; this file
 * guards the rules that make them hold.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const theme = read('src/app/theme-variables.css');

const block = (css, start) => {
  const i = css.indexOf(start);
  assert.ok(i >= 0, `block ${start}`);
  return css.slice(i, css.indexOf('\n}', i));
};
const names = (css) => new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));

const sonarBlock = block(theme, '.sonar-theme,\nbody .sonar-theme,');
const lightBlock = block(theme, 'body.light-mode {\n  color-scheme: light;');
const rootPalette = (() => {
  const i = theme.indexOf("  /* Sonar's palette is declared once, at the root");
  return theme.slice(theme.lastIndexOf(':root {', i), theme.indexOf('\n}', i));
})();

test('a Sonar surface carries the whole light token set, so dark mode cannot leak in', () => {
  const sonar = names(sonarBlock);
  const missing = [...names(lightBlock)].filter((n) => !sonar.has(n));
  assert.deepEqual(missing, [], 'tokens in body.light-mode missing from .sonar-theme');
  assert.match(sonarBlock, /color-scheme: light;/);
  /* Weight equal to body.light-mode .force-light-theme, and last in the file. */
  assert.match(sonarBlock, /body\.light-mode \.sonar-theme/);
  assert.ok(theme.lastIndexOf('.sonar-theme,') > theme.lastIndexOf('.force-light-theme,'));
});

const HEX = Object.fromEntries(
  [...rootPalette.matchAll(/(--sonar-[a-z0-9-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]),
);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lum = (c) =>
  c
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (fg, bg, a) => fg.map((v, i) => v * a + bg[i] * (1 - a));
/* The worst card pixel: a 93% white card over the densest backdrop dot (emerald at 22%). */
const WHITE = [1, 1, 1];
const card = mix(WHITE, mix(rgb('#087d59'), WHITE, 0.22), 0.93);

test('the palette is the brief palette, at the root', () => {
  for (const t of [
    '--sonar-page-background',
    '--sonar-card-background',
    '--sonar-text-primary',
    '--sonar-text-secondary',
    '--sonar-text-muted',
    '--sonar-accent',
    '--sonar-positive',
    '--sonar-negative',
    '--sonar-warning',
    '--sonar-border',
    '--sonar-chart-primary',
    '--sonar-chart-secondary',
    '--sonar-chart-grid',
    '--sonar-chart-axis',
    '--sonar-wave-opacity',
  ])
    assert.match(rootPalette, new RegExp(`${t}:`), t);
  assert.match(rootPalette, /--sonar-page-background: #ffffff;/);
  assert.match(rootPalette, /--sonar-card-background: rgba\(255, 255, 255, 0\.93\);/);
});

test('text and essential marks clear WCAG 2.2 AA on the composited card', () => {
  for (const t of [
    '--sonar-text-primary',
    '--sonar-text-secondary',
    '--sonar-text-muted',
    '--sonar-accent',
    '--sonar-accent-text',
    '--sonar-negative',
    '--sonar-warning',
    '--sonar-chart-axis',
  ])
    assert.ok(ratio(rgb(HEX[t]), card) >= 4.5, `${t} ${ratio(rgb(HEX[t]), card).toFixed(2)}:1`);
  for (const t of [
    '--sonar-chart-primary',
    '--sonar-chart-secondary',
    '--sonar-chart-tertiary',
    '--sonar-chart-quaternary',
    '--sonar-chart-quinary',
    '--sonar-chart-negative',
  ])
    assert.ok(ratio(rgb(HEX[t]), card) >= 3, `${t} ${ratio(rgb(HEX[t]), card).toFixed(2)}:1`);
});

const walk = (dir) =>
  fs
    .readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

test('no Sonar surface forces the dark theme any more', () => {
  const files = [
    ...walk('src/components/sonar'),
    ...walk('src/app/datasets/sonar'),
    'src/components/org/sonar/SonarReportPage.jsx',
  ].filter((f) => /\.jsx?$/.test(f));
  const offenders = files.filter((f) => /className=[^\n]*force-dark-theme/.test(read(f)));
  assert.deepEqual(offenders, []);
  for (const f of [
    'src/components/sonar/SonarExperience.jsx',
    'src/components/sonar/DeepResearch.jsx',
    /* Jan 2 2027: both stored-answer pages open on this one. */
    'src/components/sonar/workspace-pages/StoredAnswerPage.jsx',
    'src/components/sonar/loading/SonarLoadingState.jsx',
  ])
    assert.match(read(f), /sonar-theme/, f);
});

const white = read('src/components/sonar/sonar-white.css');

test('one shared outer gutter, equal on both sides; the frame no longer breaks out', () => {
  /* Jan 2 2027, the owner's layout directive: the shell of every answer is one file. */
  const shell = read('src/components/sonar/sonar-shell.css');
  const run = block(shell, 'html .sdr-run.sonar-theme,');
  assert.match(run, /padding-left: var\(--sonar-page-gutter\)/);
  assert.match(run, /padding-right: var\(--sonar-page-gutter\)/);
  assert.match(run, /margin-left: auto;\n {2}margin-right: auto;/);
  const wide = block(shell, '  .sonar-theme .san.san--wide {');
  assert.match(wide, /margin-left: 0;/);
  assert.match(wide, /margin-right: 0;/);
});

test('card translucency is on the background, never the element', () => {
  /* The only opacity in the layer is the decorative dots'. An `opacity: 1` reset is not
     translucency (it cancels a base-sheet fade, e.g. locked section links), so it is
     allowed. */
  const opacities = [...white.matchAll(/([^{}]+)\{[^}]*\bopacity:(?!\s*1;)/g)].map((m) =>
    m[1].trim(),
  );
  assert.deepEqual(
    opacities.filter((s) => !/::placeholder$/.test(s)),
    ['.ssk-dots'],
  );
  assert.match(white, /background: var\(--san-card\)/);
  assert.match(white, /:has\(svg\)[^{]*\{\s*background: var\(--sonar-plot-background\)/);
});

test('the backdrop is one decorative layer, quieter behind research', () => {
  const om = read('src/app/datasets/sonar/orbital-map.css');
  assert.match(block(om, '.dsi-backdrop {'), /pointer-events: none;/);
  assert.match(block(om, '.dsi-mountains {'), /opacity: var\(--sonar-wave-opacity\)/);
  assert.match(read('src/app/datasets/sonar/GlobeBackground.jsx'), /aria-hidden="true"/);
  assert.match(white, /\.dso-ground:has\(\.ssk-backdrop\) \.dso-ground-bg \{\s*display: none;/);
  assert.match(block(white, '.ssk-dots {'), /opacity: var\(--sonar-wave-opacity-research\)/);
  assert.match(read('src/components/sonar/SonarSkeleton.jsx'), /ssk-backdrop" aria-hidden="true"/);
});

test('key metrics: two lines, period on the title line, value in ink', () => {
  const jsx = read('src/components/sonar/adaptive/SonarIndustrySections.jsx');
  assert.match(jsx, /className="sind-km-period"/);
  assert.match(white, /\.sar-block--key_metrics \.sind-km-meta \{[^}]*flex-direction: row;/);
  assert.match(
    white,
    /\.sar-block--key_metrics \.sind-km-value[^{]*\{[^}]*color: var\(--text-primary\);/,
  );
  assert.match(white, /\.san\.ssk \.sxb-block\.sar-block--key_metrics \{[^}]*padding-top: 8px;/);
});

test('the in-app nav and the buttons join the white page in both account themes', () => {
  const nav = read('src/components/Layout/nav-sonar-dark.css');
  assert.match(nav, /background: var\(--sonar-page-background\) !important;/);
  assert.doesNotMatch(nav, /color-mix\(in srgb, white/);
  assert.match(read('src/styles/affect-buttons.css'), /body\.light-mode,\n\.sonar-theme,/);
});
