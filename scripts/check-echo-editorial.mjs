/**
 * Ezana Echo's editorial system (Dec 28 2026): one layout, one set of components, and charts
 * only from the registry. What fails here is what used to make articles drift apart.
 * Guide: docs/EZANA_ECHO_EDITORIAL_DESIGN_SYSTEM.md.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { devFixtureRows } from '../src/lib/echo/curated-seed.js';
import { enrichFigures, varyFigures } from '../src/lib/echo/figure-variety.js';
import {
  FIGURE_REGISTRY,
  INTENTS,
  figureEntry,
  isFigureType,
} from '../src/lib/echo/figures/registry.js';
import { selectFigure } from '../src/lib/echo/figures/select.js';
import { resolveFigure, validateFigure } from '../src/lib/echo/figures/validate.js';

const read = (f) => fs.readFileSync(f, 'utf8');
const E = 'src/components/echo';
const PAGE = 'src/app/(dashboard)/ezana-echo/[articleId]/EchoArticleClient.jsx';
const PROSE = new Set([
  'paragraph',
  'heading',
  'callout',
  'stat-grid',
  'quote',
  'image',
  'cta-callout',
  'link-list',
]);
/* Articles published after this day meet the full standard: no warning, nothing legacy. */
const STANDARD_FROM = '2026-12-28';
const articles = devFixtureRows();
const drawn = (a) =>
  enrichFigures(varyFigures(a.content_blocks || [], a.article_slug), {
    slug: a.article_slug,
    globeRail: a.globe_rail,
  });

test('the renderer and the registry list the same charts', () => {
  const src = read(`${E}/figures/EchoFigureRenderer.jsx`);
  const body = src.slice(src.indexOf('const RENDERERS'), src.indexOf('export function'));
  const keys = [...body.matchAll(/^ {2}'?([a-z-]+)'?: (?:chart|dynamic)\(/gm)].map((m) => m[1]);
  assert.deepEqual(keys.sort(), [...FIGURE_REGISTRY.keys()].sort());
});

test('every registry entry is complete, and its fallback exists', () => {
  for (const f of FIGURE_REGISTRY.values()) {
    for (const k of [
      'name',
      'intents',
      'structure',
      'required',
      'optional',
      'units',
      'read',
      'phone',
      'interactions',
      'a11y',
    ])
      assert.ok(f[k] !== undefined, `${f.id}: ${k}`);
    for (const i of Object.keys(f.intents)) assert.ok(INTENTS[i], `${f.id}: intent ${i}`);
    if (!f.legacy) assert.ok(f.count && f.min >= 1 && f.max > f.min, `${f.id}: size`);
    if (f.fallback) assert.ok(figureEntry(f.fallback), `${f.id}: fallback ${f.fallback}`);
  }
});

test('every article uses only registered blocks, and every figure can be drawn', () => {
  assert.ok(articles.length > 40);
  for (const a of articles)
    for (const b of drawn(a)) {
      const at = `${a.article_slug}: ${b.type} ${b.figureLabel || ''}`;
      assert.ok(PROSE.has(b.type) || isFigureType(b.type), `${at} is not registered`);
      if (!isFigureType(b.type)) continue;
      assert.deepEqual(validateFigure(b).errors, [], at);
      assert.ok(resolveFigure(b), at);
    }
});

test('new articles meet the full standard', () => {
  for (const a of articles) {
    if (String(a.published_at || '').slice(0, 10) <= STANDARD_FROM) continue;
    const figures = (a.content_blocks || []).filter((b) => isFigureType(b.type));
    figures.forEach((b, i) => {
      const at = `${a.article_slug}: ${b.figureLabel || b.type}`;
      const v = validateFigure(b);
      assert.ok(!v.entry.legacy, `${at}: ${b.type} is kept for old articles only`);
      assert.deepEqual(v.warnings, [], at);
      assert.match(
        String(b.figureLabel),
        new RegExp(`^FIG\\. ${i + 1}\\b`),
        `${at}: numbered in order`,
      );
      if (b.override) assert.ok(b.override.reason, `${at}: an override says why`);
      else if (b.intent && !v.entry.intents[b.intent])
        assert.fail(`${at}: ${b.type} does not answer "${b.intent}"`);
    });
  }
});

test('an article carries content, never styling or code', () => {
  for (const a of articles) {
    const s = JSON.stringify(a.content_blocks || []);
    assert.doesNotMatch(
      s,
      /"(className|style|css|html|dangerouslySetInnerHTML|script)":/,
      a.article_slug,
    );
    assert.doesNotMatch(s, /<script|<style|javascript:/i, a.article_slug);
  }
});

test('the selector answers the usual questions the way the guide says', () => {
  const pick = (s) => selectFigure(s).choice;
  assert.equal(pick({ intent: 'compare', structure: 'categories', items: 9 }), 'dossier-bars');
  assert.equal(pick({ intent: 'compare-context', items: 9, context: true }), 'dossier-bars');
  assert.equal(
    pick({ intent: 'compare-context', items: 9, context: true, comparable: false }),
    'dossier-table',
  );
  assert.equal(pick({ intent: 'trend', observations: 12 }), 'glow-line');
  assert.equal(pick({ intent: 'geography', items: 30 }), 'tile-grid');
  assert.equal(pick({ intent: 'flow', items: 8 }), 'clearing-sankey');
  assert.equal(pick({ intent: 'chronology', items: 12 }), 'wall-timeline');
  assert.equal(pick({ intent: 'correlation', items: 12 }), 'bubble-field');
  assert.equal(pick({ intent: 'bridge', items: 9 }), 'revision-ledger');
  assert.equal(pick({ intent: 'multi-metric', items: 6 }), 'adjudication-matrix');
  assert.equal(pick({ intent: 'distribution', items: 5 }), 'ridgeline');
  assert.equal(pick({ intent: 'process', items: 4 }), 'stage-boards');
  assert.equal(pick({ intent: 'precise', items: 12, units: 'mixed' }), 'dossier-table');
});

test('the selector refuses what would mislead', () => {
  const round = (s) => selectFigure({ intent: 'composition', ...s }).ranked.map((r) => r.id);
  assert.ok(round({ items: 4 }).includes('donut'));
  assert.ok(!round({ items: 14 }).includes('donut'), 'a donut of fourteen slices');
  assert.ok(!round({ items: 6, alike: true }).includes('donut'), 'slices of the same size');
  assert.ok(!round({ items: 4, negative: true }).includes('donut'), 'a negative share');
  assert.equal(selectFigure({ intent: 'trend', observations: 2 }).choice, null);
  const none = selectFigure({ intent: 'compare', items: 9, sourced: false });
  assert.equal(none.choice, null);
  assert.match(none.advice, /source/);
  assert.throws(() => selectFigure({ intent: 'decoration' }));
});

test('a figure with unsound data falls back, or is not drawn', () => {
  const rows = [
    { name: 'A', anchor: '$5B', anchorValue: 5 },
    { name: 'B', anchor: '-$2B', anchorValue: -2 },
  ];
  assert.equal(resolveFigure({ type: 'dossier-bars', rows }).type, 'dossier-table');
  assert.equal(resolveFigure({ type: 'dossier-bars', rows: [] }), null);
  assert.equal(resolveFigure({ type: 'made-up' }), null);
  assert.equal(resolveFigure({ type: 'donut', slices: [{ value: 'x' }] }), null);
  assert.ok(
    !validateFigure({ type: 'multi-axis', categories: ['a', 'b'], series: [{ values: [1] }] }).ok,
  );
});

test('a published figure is redrawn only for a better fit, the same way every time', () => {
  const [a, b] = [0, 1].map(() => articles.map((x) => JSON.stringify(drawn(x).map((y) => y.type))));
  assert.deepEqual(a, b);
  const thiel = articles.find((x) => x.article_slug === 'peter-thiel-worldview-2026');
  assert.equal(drawn(thiel).length, thiel.content_blocks.length);
  /* Nothing is added that only repeats the figure above it. */
  for (const x of articles)
    assert.ok(drawn(x).filter((y) => y.derived).length <= 1, x.article_slug);
});

test('one frame, one explanation, one dossier, one white', () => {
  const page = read(PAGE);
  assert.doesNotMatch(page, /recharts|dotted-map|ezana-echo-article-/, 'the page only lays out');
  assert.match(page, /id="echo-explanation-slot"/);
  for (const f of fs.readdirSync(`${E}/figures`).filter((x) => /^Echo.*\.jsx$/.test(x))) {
    if (/^Echo(FigureShell|FigureRenderer|DossierPanel|LegacyCharts)/.test(f)) continue;
    assert.match(read(`${E}/figures/${f}`), /<EchoFigureShell/, `${f} is not in the shared frame`);
  }
  assert.match(read(`${E}/echo-article-white.css`), /--bg-primary: var\(--nav-bg-solid\)/);
  const css = read(`${E}/echo-editorial.css`) + read(`${E}/echo-explanation.css`);
  for (const c of [
    'echo-callout',
    'echo-cta-callout',
    'echo-pullquote',
    'echo-field',
    'echo-related',
  ])
    assert.ok(css.includes(`.${c}`), c);
  const rest =
    read('src/app/(dashboard)/ezana-echo/ezana-echo.css') +
    read(`${E}/footer/echo-article-footer.css`);
  assert.doesNotMatch(
    rest,
    /\.echo-(callout|cta-callout|pullquote|related|more-input|comments-textarea)\b/,
  );
});

test('decorative motion stops when it is asked to', () => {
  for (const f of ['echo-editorial.css', 'echo-explanation.css', 'figures/echo-figures.css'])
    assert.match(read(`${E}/${f}`), /prefers-reduced-motion: reduce/, f);
  const x = read(`${E}/echo-explanation.css`);
  assert.match(x, /ekp-shimmer 3s/);
  assert.match(x, /is-offscreen[^{]*\{\s*animation-play-state: paused/);
});

test('every article has the same margins, with or without a globe', () => {
  const css = read(`${E}/echo-article-layout.css`) + read(`${E}/echo-article-hero.css`);
  assert.doesNotMatch(
    css + read(PAGE) + read(`${E}/EchoArticleHero.jsx`),
    /--grail\b|echo-has-grail/,
  );
});

test('an image missing from one deployment is never cached as missing', () => {
  const src = read('src/lib/echo/hub-cache.js');
  const cached = src.slice(
    src.indexOf('function slim'),
    src.indexOf('export const withPresentImages'),
  );
  assert.doesNotMatch(cached, /keep\(/, 'the cached story keeps its image path');
  assert.match(src, /hub\.articles\.map\(withPresentImages\)/);
});

test('the explanation card is the pricing metal with bone text and no boxes inside', () => {
  const x = read(`${E}/echo-explanation.css`);
  assert.match(x, /background: var\(--brand-band-metal\)/);
  assert.match(x, /--ekp-ink: var\(--brand-band-bone\)/);
  const inside = x.slice(x.indexOf('The parts under the definition'));
  assert.ok(inside.length < x.length);
  assert.doesNotMatch(
    inside,
    /background: (var\(--(bg|surface|card)|white|#)|--text-|--emerald-text/,
  );
});
