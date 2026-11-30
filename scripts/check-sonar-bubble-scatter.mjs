/**
 * Sonar bubble scatter (Nov 30 2026): every Sonar scatter or bubble chart is drawn by
 * SonarBubbleScatter, whose design is the Ezana Echo bubble field ("Ten largest accounts in
 * Congress", ossoff-2028-money article). Deterministic, no network, no model calls.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-bubble-scatter.mjs
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const M = await import('../src/lib/charts/bubble-scatter-model.js');
const L = await import('../src/lib/charts/bubble-labels.js');
const SC = await import('../src/lib/sonar/dashboard/screen-charts.js');
const Fx = await import('../src/lib/sonar/dashboard/fixtures.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inCircle = (r, c) => {
  const nx = Math.max(r.x, Math.min(c.cx, r.x + r.w));
  const ny = Math.max(r.y, Math.min(c.cy, r.y + r.h));
  return (c.cx - nx) ** 2 + (c.cy - ny) ** 2 < c.r ** 2;
};

test("the wide frame and bubble scale are the Echo bubble field's", () => {
  const echo = read('src/components/echo/figures/EchoBubbleField.jsx');
  const w = M.BUBBLE_FRAMES.wide;
  assert.match(echo, new RegExp(`const W = ${w.W};`));
  assert.match(echo, new RegExp(`const H = ${w.H};`));
  assert.match(
    echo,
    new RegExp(`const PAD = \\{ l: ${w.PAD.l}, r: ${w.PAD.r}, t: ${w.PAD.t}, b: ${w.PAD.b} \\};`),
  );
  assert.match(echo, new RegExp(`const MAX_R = ${w.MAX_R};`));
  assert.match(echo, new RegExp(`const MIN_R = ${w.MIN_R};`));
  /* Same marks: 0.28 fill, 1.4 ring, settled at 0.5; same grid, annotation and type tokens. */
  const css = read('src/components/sonar/charts/sonar-bubble-scatter.css');
  for (const rule of [
    /fill-opacity: 0\.28/,
    /stroke-width: 1\.4/,
    /opacity: 0\.5/,
    /stroke: var\(--echo-chart-grid\)/,
    /stroke: var\(--echo-chart-annotation\)/,
    /stroke-dasharray: 6 4/,
    /fill: var\(--emerald-bg-subtle\)/,
    /font-family: var\(--font-serif\)/,
  ])
    assert.match(css, rule);
});

test('Echo and Sonar share one label engine, and Echo still uses every bubble as an obstacle', () => {
  assert.match(
    read('src/components/echo/figures/EchoBubbleField.jsx'),
    /from '@\/lib\/charts\/bubble-labels'/,
  );
  assert.match(read('src/lib/charts/bubble-scatter-model.js'), /from '\.\/bubble-labels\.js'/);
  assert.match(read('src/lib/charts/bubble-labels.js'), /obstacles = bubbles/);
});

test('every Sonar scatter renderer draws with SonarBubbleScatter', () => {
  for (const f of [
    'src/components/sonar/research/ScreenDashboard.jsx',
    'src/components/sonar/research/CompositionReport.jsx',
    'src/components/sonar/macro/CountryRankPanel.jsx',
    'src/components/sonar/research/ResearchBoard.jsx',
  ]) {
    const src = read(f);
    assert.match(
      src,
      /import SonarBubbleScatter from '@\/components\/sonar\/charts\/SonarBubbleScatter'/,
      f,
    );
    assert.match(src, /<SonarBubbleScatter/, f);
    /* No hand-drawn scatter dots left behind. */
    assert.doesNotMatch(src, /className=\{?['"`](ssd-dot|scr5-dot|crk-dot)/, f);
  }
  /* Generic scatter or bubble visualizations route there too. */
  assert.match(
    read('src/components/sonar/research/ResearchBoard.jsx'),
    /\(v\.type === 'scatter' \|\| v\.type === 'bubble'\) && scatterPoints\(v\)\.length >= 2/,
  );
});

/* The semiconductor screen's margin-against-breadth points, from the live-shape fixture. */
function screenPoints() {
  const st = Fx.fixtureByKey('live-semis-screen').build();
  const detail = (st.composition?.analyses || []).find((a) => a.screenDetail)?.screenDetail;
  const s = SC.marginBreadthScatter(detail);
  assert.equal(s.ok, true);
  return {
    s,
    pts: s.points.map((p) => ({
      key: p.ticker,
      label: p.ticker,
      x: p.x,
      y: p.y,
      z: p.size,
      tone: p.match ? 'match' : 'muted',
    })),
  };
}

for (const key of ['wide', 'compact']) {
  test(`screen scatter (${key} frame): labels never overlap a label or another bubble, inside the plot`, () => {
    const { s, pts } = screenPoints();
    const F = M.BUBBLE_FRAMES[key];
    const m = M.bubbleScatterModel(pts, {
      frame: F,
      xThreshold: s.threshold,
      yThreshold: 0,
      zLabel: 'Revenue',
    });
    assert.equal(m.count, pts.length);
    assert.equal(m.hasZ, true);
    const boxes = m.bubbles.map((b) => [b, m.labels.get(b.key)]);
    assert.ok(
      boxes.every(([, r]) => r),
      'every point is labelled',
    );
    for (const [b, r] of boxes) {
      assert.ok(r.x >= F.PAD.l && r.x + r.w <= F.W && r.y >= F.PAD.t && r.y + r.h <= F.H - F.PAD.b);
      for (const [o, q] of boxes) {
        if (o === b) continue;
        assert.ok(!overlap(r, q), `${b.label} label overlaps ${o.label} label`);
        assert.ok(!inCircle(r, o), `${b.label} label covers ${o.label}`);
      }
    }
    /* The margin threshold and the zero line are inside the domain. */
    assert.ok(m.tx(s.threshold) > m.x0 && m.tx(s.threshold) < m.x1);
    assert.ok(m.y0 < 0 && m.y1 > 0);
  });
}

test('bubble area encodes the size value (square-root radius, 6 to 38), as Echo', () => {
  const m = M.bubbleScatterModel(
    [
      { label: 'A', x: 1, y: 1, z: 100 },
      { label: 'B', x: 2, y: 2, z: 25 },
      { label: 'C', x: 3, y: 3, z: 0.0001 },
    ],
    { zLabel: 'Revenue' },
  );
  const r = Object.fromEntries(m.bubbles.map((b) => [b.label, b.r]));
  assert.equal(r.A, 38);
  assert.equal(r.B, 19);
  assert.equal(r.C, 6);
  /* Without a size value every bubble is the same size and there is no size legend line. */
  const even = M.bubbleScatterModel([
    { label: 'A', x: 1, y: 1 },
    { label: 'B', x: 2, y: 2 },
  ]);
  assert.equal(even.hasZ, false);
  assert.deepEqual([...new Set(even.bubbles.map((b) => b.r))], [M.EVEN_R]);
});

test('missing values are left out, a clamped value says so, and a log axis ticks in value terms', () => {
  const m = M.bubbleScatterModel(
    [
      { label: 'A', x: 1e9, y: 2 },
      { label: 'B', x: 1e12, y: 40 },
      { label: 'C', x: null, y: 1 },
      { label: 'D', x: 0, y: 1 },
    ],
    { xLog: true, yDomain: { min: -15, max: 20 } },
  );
  assert.equal(m.count, 2);
  assert.match(m.bubbles.find((b) => b.label === 'B').title, /beyond the y range/);
  assert.ok(m.y1 <= 20 * 1.1);
  assert.ok(m.xTicks[0] < 1e9 && m.xTicks[2] > 1e12);
});

test('a dense cloud: unlabelled context points do not push labels away', () => {
  const cloud = Array.from({ length: 120 }, (_, i) => ({
    key: `c${i}`,
    label: `C${i}`,
    showLabel: false,
    x: 1 + (i % 12),
    y: Math.floor(i / 12),
    tone: 'muted',
  }));
  const named = [
    { key: 'a', label: 'Alpha', x: 6, y: 5 },
    { key: 'b', label: 'Beta', x: 7, y: 5 },
  ];
  const m = M.bubbleScatterModel([...cloud, ...named], { evenRadius: 4 });
  assert.equal(m.cloud, true);
  assert.equal(m.labels.size, 2);
  for (const k of ['a', 'b']) {
    const b = m.bubbles.find((x) => x.key === k);
    const r = m.labels.get(k);
    const d = Math.hypot(b.cx - (r.x + r.w / 2), b.cy - (r.y + r.h / 2));
    assert.ok(d < 60, `${k} label sits ${d.toFixed(0)} units from its point`);
  }
});

test('label engine defaults keep Echo behaviour (all bubbles labelled and obstacles)', () => {
  const bubbles = [
    { key: 1, label: 'One', cx: 200, cy: 200, r: 30 },
    { key: 2, label: 'Two', cx: 260, cy: 200, r: 20 },
  ];
  const out = L.layoutLabels(bubbles, { l: 0, r: 680, t: 0, b: 520 });
  assert.equal(out.size, 2);
  for (const [k, r] of out) for (const b of bubbles) if (b.key !== k) assert.ok(!inCircle(r, b));
});

test('no model or provider request was made', () => {
  assert.equal(llmRequests.length, 0);
});
