/**
 * Sonar card colour system (Dec 1 2026). The canonical palette (docs/sonar/card-colours/spec,
 * from the Claude Design sonar-card-colors.zip) lives in one token file,
 * src/components/sonar/sonar-card-colors.css, scoped to the Sonar answer. This suite pins the
 * values, the scope, the role / status / source mappings and the content-aware screen layout.
 * Deterministic, no network, no model calls.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-card-colors.mjs
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const DS = await import('../src/lib/sonar/desk-summary.js');
const SC = await import('../src/lib/sonar/dashboard/screen-charts.js');
const M = await import('../src/lib/charts/bubble-scatter-model.js');
const Fx = await import('../src/lib/sonar/dashboard/fixtures.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const SPEC = JSON.parse(read('docs/sonar/card-colours/spec/sonar-card-colors.json'));
const TOKENS = read('src/components/sonar/sonar-card-colors.css');
/* Lowercase, no spaces, decimals canonical (0.30 and .3 are the same alpha). */
const norm = (v) =>
  String(v)
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\d*\.\d+/g, (n) => String(parseFloat(n)));
const CODE = TOKENS.replace(/\/\*[\s\S]*?\*\//g, '');

/* ── 1. values ─────────────────────────────────────────────────────────── */

test('every colour in the canonical JSON is declared in the token file, exactly', () => {
  const values = [];
  const walk = (o) => {
    if (Array.isArray(o)) return;
    if (o && typeof o === 'object') Object.values(o).forEach(walk);
    else if (typeof o === 'string' && /^(#[0-9a-f]{3,8}|rgba?\()/i.test(o)) values.push(o);
  };
  walk(SPEC);
  assert.ok(values.length > 40, `the spec has its full palette (${values.length})`);
  const css = norm(TOKENS);
  const missing = [...new Set(values)].filter((v) => !css.includes(norm(v)));
  assert.deepEqual(missing, [], 'colours missing from sonar-card-colors.css');
});

test('the core surfaces and text tokens carry the spec values', () => {
  const decl = (name) => {
    const m = TOKENS.match(new RegExp(`${name}:\\s*([^;]+);`));
    return m ? norm(m[1]) : null;
  };
  assert.equal(decl('--sonar-canvas'), norm(SPEC.surfaces.canvas));
  assert.equal(decl('--sonar-card'), norm(SPEC.surfaces.card));
  assert.equal(decl('--sonar-inset'), norm(SPEC.surfaces.inset));
  assert.equal(decl('--sonar-plot'), norm(SPEC.surfaces.plot));
  assert.equal(decl('--sonar-frame'), norm(SPEC.surfaces.frame));
  assert.equal(SPEC.text.faint.toLowerCase(), '#7d8796', 'faint replaces #6b7280');
  assert.ok(!/#6b7280/i.test(CODE), 'the old faint grey is gone from the token file');
});

/* ── 2. scope ──────────────────────────────────────────────────────────── */

test('the palette is scoped to the Sonar answer, never :root', () => {
  assert.ok(!/:root/.test(CODE), 'no :root block');
  assert.match(TOKENS, /\.force-dark-theme :is\(\.san, \.srb, \.srr, \.sfu\)/);
  /* One authoritative source: no other stylesheet re-declares the canonical names. */
  for (const f of [
    'src/components/sonar/sonar-tokens.css',
    'src/components/sonar/research/research-board.css',
    'src/components/sonar/research/screen-dashboard.css',
    'src/components/sonar/sonar-desk-summary.css',
  ]) {
    assert.doesNotMatch(read(f), /--(?:sonar-card|role-answer-frame|chart-qualifies-fill)\s*:/, f);
  }
  assert.match(read('scripts/check-branding.mjs'), /sonar-card-colors\\\.css/);
});

/* ── 3. roles, status chips, source badges ────────────────────────────── */

test('five roles, each with an icon tile and an eyebrow; no card wears a role frame', () => {
  for (const r of ['answer', 'evidence', 'method', 'caveat', 'explore'])
    assert.match(TOKENS, new RegExp(`\\.role-${r}\\s*\\{`), r);
  assert.match(TOKENS, /\.sonar-card__icon\s*\{[^}]*width: 28px/);
  assert.match(TOKENS, /\.sonar-card__eyebrow\s*\{/);
  const uses = [];
  for (const f of [
    'src/components/sonar/research/research-board.css',
    'src/components/sonar/research/screen-dashboard.css',
    'src/components/sonar/sonar-follow-up.css',
    'src/components/sonar/sonar-desk-summary.css',
  ])
    if (/var\(--role-answer-frame/.test(read(f))) uses.push(f);
  /* Dec 1 2026 (glass card refinement): the Desk Summary wears the same white outline as every
     card; emerald stays its header accent. The token stays declared (spec), unused. */
  assert.deepEqual(uses, []);
});

test('six status chips; a dataset still loading is slate dashed, never red', () => {
  for (const s of ['pass', 'flag', 'load', 'fail', 'nodata', 'count'])
    assert.match(TOKENS, new RegExp(`\\.status--${s}\\s*\\{`), s);
  assert.match(TOKENS, /\.status--load\s*\{[^}]*dashed/);
  assert.deepEqual(
    { ...SC.STATUS_CHIP },
    { pass: 'pass', warn: 'flag', load: 'load', fail: 'fail', nodata: 'nodata' },
  );
  const st = Fx.fixtureByKey('live-semis-screen').build();
  const detail = (st.composition?.analyses || []).find((a) => a.screenDetail)?.screenDetail;
  const checks = SC.screenChecks(detail);
  const cls = checks.find((c) => /classif/i.test(c.label));
  if (cls) assert.notEqual(cls.status, 'fail', 'classification loading is not a failure');
});

test('source badges: E Ezana, S filing, R research, I registry', () => {
  assert.deepEqual(DS.SOURCE_BADGE, { ezana: 'E', filing: 'S', research: 'R', registry: 'I' });
  assert.equal(DS.sourceType({ label: 'SEC EDGAR 10-K' }), 'filing');
  assert.equal(DS.sourceType({ label: '13F holdings' }), 'filing');
  assert.equal(
    DS.sourceType({ kind: 'web', label: 'Chip stocks slide', sub: 'reuters.com' }),
    'research',
  );
  assert.equal(DS.sourceType({ kind: 'dataset', label: 'Ezana price store' }), 'ezana');
  assert.equal(DS.CATEGORY_SOURCE_TYPE.corporate_filings, 'filing');
  assert.equal(DS.CATEGORY_SOURCE_TYPE.news, 'research');
  assert.equal(DS.CATEGORY_SOURCE_TYPE.market_data, 'ezana');
  for (const k of ['ezana', 'filing', 'research', 'registry'])
    assert.match(TOKENS, new RegExp(`\\.source-badge--${k}\\s*\\{`), k);
});

test('a takeaway marker states its status: held amber ring, missed slate, else emerald', () => {
  assert.equal(DS.takeawayStatus('SMTK is held for data review (margin above 100%)'), 'held');
  assert.equal(DS.takeawayStatus('AVGO passed the margin bar but missed on breadth'), 'missed');
  assert.equal(DS.takeawayStatus('Five companies passed both conditions'), 'answer');
  assert.equal(DS.takeawayStatus(null), 'answer');
});

/* ── 4. chart marks ────────────────────────────────────────────────────── */

test('chart marks use the canonical qualifies / missed / held / threshold colours', () => {
  const css = read('src/components/sonar/research/screen-dashboard.css');
  assert.match(css, /var\(--chart-qualifies-fill/);
  assert.match(css, /var\(--chart-missed-fill/);
  assert.match(css, /var\(--chart-held-stroke/);
  assert.match(css, /var\(--chart-threshold/);
  assert.match(css, /var\(--chart-funnel-step/);
  assert.match(css, /var\(--chart-funnel-result/);
  assert.ok(
    !/--red|--status-fail/.test(css.match(/fill-off[^}]*}/)?.[0] || ''),
    'misses are not red',
  );
  const bs = read('src/components/sonar/charts/sonar-bubble-scatter.css');
  assert.match(bs, /is-held[^}]*stroke-dasharray/);
});

test('the bubble model gives a size key and reserves the zone label from point labels', () => {
  const st = Fx.fixtureByKey('live-semis-screen').build();
  const detail = (st.composition?.analyses || []).find((a) => a.screenDetail)?.screenDetail;
  const s = SC.marginBreadthScatter(detail);
  const pts = s.points.map((p) => ({ key: p.ticker, label: p.ticker, x: p.x, y: p.y, z: p.size }));
  const m = M.bubbleScatterModel(pts, {
    frame: M.BUBBLE_FRAMES.wide,
    xThreshold: s.threshold,
    yThreshold: 0,
    zLabel: 'Revenue',
    zoneLabel: 'Both conditions met',
    sizeKeyWanted: true,
  });
  assert.ok(m.sizeKey.length >= 1 && m.sizeKey.every((k) => k.value > 0 && k.r > 0));
  assert.ok(m.zone && m.zoneText);
  if (m.zoneText.inside) {
    const w = 'Both conditions met'.length * 7.8 + 8;
    const box = { x: m.zoneText.x - w + 4, y: m.zoneText.y - 14, w, h: 20 };
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [k, r] of m.labels) assert.ok(!hit(r, box), `${k} label crosses the zone label`);
  }
});

/* ── 5. content-aware composition ──────────────────────────────────────── */

test('the screen pairs cards by content height; nothing is stretched to a neighbour', () => {
  const st = Fx.fixtureByKey('live-semis-screen').build();
  const detail = (st.composition?.analyses || []).find((a) => a.screenDetail)?.screenDetail;
  const bp = SC.screenBlueprint(detail);
  const cards = SC.screenLayoutCards(bp, detail);
  for (const c of cards) assert.ok(c.h > 0 && (c.span === 7 || c.span === 5), c.id);
  const rows = SC.screenLayout(cards);
  const placed = rows.flatMap((r) =>
    r.kind === 'pair' ? [r.primary, ...r.column] : r.ids || [r.id],
  );
  assert.deepEqual([...placed].sort(), cards.map((c) => c.id).sort(), 'every card placed once');
  assert.ok(
    rows.some((r) => r.kind === 'pair'),
    'a wide chart is paired',
  );
  /* Chart height follows the category count. */
  const margin = cards.find((c) => c.id === 'margin');
  if (margin) assert.ok(margin.h >= bp.margin.rows.length * SC.LAYOUT_ROW);
  const css = read('src/components/sonar/research/screen-dashboard.css');
  assert.match(css, /\.ssd-row \{[^}]*align-items: start;/);
  assert.ok(!/\.ssd-card\s*\{[^}]*height: 100%/.test(css), 'no forced equal heights');
});

test('no model or network calls', () => {
  assert.equal(llmRequests.length, 0);
});
