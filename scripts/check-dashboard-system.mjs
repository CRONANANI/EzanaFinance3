/**
 * The parts every dashboard shares (January 2, 2027): how a figure is drawn, how it is written, what a long table
 * does beside a short one, and what the gap between two returns is called.
 *   node --no-warnings --test scripts/check-dashboard-system.mjs
 * Rules: docs/EZANA_DESIGN_SYSTEM.md, sections 9, 18 and 19.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as F from '../src/lib/format/financial.js';
import * as A from '../src/lib/org-pitch-archive.js';
import { computeHindsight } from '../src/lib/org-hindsight.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const req = createRequire(path.join(ROOT, 'package.json'));
const Module = req('module');
const { addHook } = req('pirates');
const { transform } = req('sucrase');
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolve(request, parent, ...rest) {
  if (request.startsWith('@/')) request = path.join(ROOT, 'src', request.slice(2));
  return resolveFilename.call(this, request, parent, ...rest);
};
Module._extensions['.css'] = () => {};
addHook(
  (code, filename) =>
    transform(code, {
      transforms: ['jsx', 'imports'],
      jsxRuntime: 'automatic',
      production: true,
      filePath: filename,
    }).code,
  { exts: ['.js', '.jsx'], matcher: (f) => f.startsWith(path.join(ROOT, 'src')) },
);
Module._extensions['.jsx'] = Module._extensions['.jsx'] || Module._extensions['.js'];
const { createElement: h } = req('react');
const { renderToStaticMarkup } = req('react-dom/server');
const M = req(path.join(ROOT, 'src/components/ds/SummaryMetric.jsx'));
const Parts = req(path.join(ROOT, 'src/components/org/command-center/parts.jsx'));

function walk(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(jsx?|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

/* ── how a figure is written ───────────────────────────────────────────── */

test('each kind of figure has its own unit, sign and precision', () => {
  assert.equal(F.money(240050.1), '$240,050.10');
  assert.equal(F.money(-5), '-$5.00');
  assert.equal(F.signedMoney(76445), '+$76,445.00');
  assert.equal(F.percent(21.634), '21.63%');
  assert.equal(F.signedPercent(-0.92), '-0.92%');
  assert.equal(F.points(36.65), '+36.65 pp');
  assert.equal(F.basisPoints(0.25), '+25 bps');
  assert.equal(F.multiple(24.61), '24.6x');
  assert.equal(F.multiple(-3), 'Not meaningful');
  assert.equal(F.ratio(1.236), '1.24');
  assert.equal(F.count(1204), '1,204');
});

test('missing is N/A and never zero, and zero has no sign and no colour', () => {
  for (const [name, f] of Object.entries(F))
    if (typeof f === 'function' && !['finite', 'fullMoney', 'toneOfFigure'].includes(name))
      for (const v of [null, undefined, '', NaN, Infinity, 'x', false])
        assert.equal(f(v), 'N/A', `${name}(${String(v)})`);
  assert.equal(F.signedPercent(0), '0.00%');
  assert.equal(F.signedPercent(-0.001), '0.00%', 'what is printed decides the sign');
  assert.equal(F.toneOfFigure(0.001), null);
  assert.equal(F.toneOfFigure(-0.5), 'neg');
  assert.equal(F.toneOfFigure(null), null);
});

test('a shortened amount keeps the exact one within reach', () => {
  assert.equal(F.moneyCompact(4_921_300), '$4.92M');
  assert.equal(F.moneyCompact(-1.2e12), '-$1.20T');
  assert.equal(F.moneyCompact(12), '$12.00');
  assert.equal(F.fullMoney(4_921_300), '$4,921,300.00');
  assert.equal(F.fullMoney(12), undefined);
  const html = renderToStaticMarkup(
    h(M.SummaryMetric, { label: 'Value', full: F.fullMoney(4_921_300) }, '$4.92M'),
  );
  assert.match(html, /title="\$4,921,300\.00"/);
  assert.match(html, /aria-hidden="true">\$4\.92M<.*ds-sr-only">\$4,921,300\.00</);
});

test('the modules that wrote money their own way now share one', () => {
  for (const f of [
    'org-command-center',
    'org-reports-model',
    'org-pitch-pipeline-model',
    'org-community-model',
    'org-company-research-model',
    'org-mock-portfolio-model',
    'council-rankings-model',
    'trading/account-view',
    'trading/mock-ticket',
    'research/company-research',
  ])
    assert.match(read(`src/lib/${f}.js`), /format\/financial\.js'/, f);
});

/* ── how a figure is drawn ─────────────────────────────────────────────── */

const row = (props) =>
  renderToStaticMarkup(
    h(M.SummaryMetrics, { label: 'Row', ...props }, h(M.SummaryMetric, { label: 'A' }, '1')),
  );

test('four kinds of metric, one component, and sizes in one file', () => {
  assert.match(row(), /class="ds-smetrics"/);
  assert.match(row({ variant: 'analytical' }), /class="ds-smetrics ds-smetrics--analytical"/);
  assert.match(
    renderToStaticMarkup(h(M.SummaryMetric, { label: 'A', variant: 'featured' }, '1')),
    /ds-smetric--featured/,
  );
  const css = read('src/components/ds/ds.css');
  for (const k of ['--analytical', '--edges']) assert.ok(css.includes(`.ds-smetrics${k}`), k);
  for (const f of walk('src').filter((x) => x.endsWith('.css')))
    if (!/ds\/ds\.css$|org-workspace\.css$/.test(f))
      assert.doesNotMatch(read(f), /\.ds-smetric__value\s*\{[^}]*font-size/, f);
});

test('the rows of figures that had a style of their own stay gone', () => {
  const gone =
    /\.(cmk-kpi|cwl-kpi|ecc-kpi|cue-kpi|hc-kpi|re-kpi|cfx-kpi|cfc-kpi|pcx-stat-|pcc-stat|ftqm-stat|trd-dash-metric|ptr-hero-stat)/;
  for (const f of walk('src').filter((x) => x.endsWith('.css')))
    assert.doesNotMatch(read(f), gone, f);
});

test('an unchecked box shows no tick in either theme', () => {
  const css = read('src/components/ds/ds.css');
  assert.match(css, /\.ds-checkbox-box \{[^}]*color: transparent/);
  assert.match(css, /input:checked \+ \.ds-checkbox-box \{[^}]*color: white/);
});

/* ── a long table beside short sections ────────────────────────────────── */

test('the first rows are shown, all of them stay within reach, and one row is never hidden', () => {
  const Probe = ({ n, first }) => {
    const [rows, more] = Parts.useFirstRows(
      Array.from({ length: n }, (_, i) => i),
      first,
    );
    return h('div', { 'data-n': rows.length }, more);
  };
  const html = (n, first) => renderToStaticMarkup(h(Probe, { n, first }));
  assert.match(html(26, 10), /data-n="10".*aria-expanded="false".*Show all 26/);
  assert.match(html(11, 10), /data-n="11"><\/div>/);
  assert.match(html(3, 10), /data-n="3"><\/div>/);
  assert.match(html(0, 10), /data-n="0"><\/div>/);
  /* It is given the whole list, filtered and sorted already. */
  for (const f of [
    'src/components/org/research-library/LibraryView.jsx',
    'src/components/org/sonar/ReportsTab.jsx',
    'src/components/org/pitches/PitchPipelinePage.jsx',
  ])
    assert.match(read(f), /useFirstRows\((?:notes|archive|record)\b/, f);
});

/* ── excess return, and alpha ──────────────────────────────────────────── */

test('a pitch’s gap to the market is a plain difference, so no council page calls it alpha', () => {
  const hist = (a, b) => [
    { date: '2026-01-05', close: a },
    { date: '2026-06-05', close: b },
  ];
  const r = computeHindsight({
    pitch: { decision_at: '2026-01-05' },
    tickerHistory: hist(100, 130),
    spyHistory: hist(100, 110),
  });
  assert.equal(r.alpha_pct, 20, 'the return less the market, and nothing else');
  for (const f of [
    ...walk('src/components/org'),
    ...walk('src/app/(dashboard)/org-team-hub'),
    'src/lib/org-recognition-model.js',
  ].filter((x) => /\.jsx?$/.test(x))) {
    /* What a council reports itself keeps its word: how it was measured is not known. */
    if (/council-rankings|CouncilFundClient/.test(f)) continue;
    const words = read(f)
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
      .replace(/[\w.?]*(?:alpha_|_alpha|Alpha|alphaPct)\w*/g, '');
    assert.doesNotMatch(words, />\s*(?:Avg |Average )?alpha\b|['"`](?:Avg |Average )?Alpha\b/i, f);
  }
  assert.match(
    read('src/components/quants/lab/BacktestReport.jsx'),
    /label="Alpha"[\s\S]{0,140}Jensen/,
    'a regression still says alpha',
  );
});

/* ── the pitch archive ─────────────────────────────────────────────────── */

const pitch = (x = {}) => ({
  id: 'a',
  ticker: 'AAA',
  decision: 'accepted',
  decision_at: '2026-03-02T12:00:00Z',
  vote_yes_count: 5,
  vote_no_count: 1,
  vote_abstain_count: 0,
  hindsight: { return_pct: 12, benchmark_return_pct: 4, alpha_pct: 8 },
  ...x,
});

test('an outcome is three figures, and one that is missing is not zero', () => {
  const o = A.outcomeOf(pitch());
  assert.deepEqual([o.return, o.market, o.gap], ['+12.0%', '+4.0%', '+8.0 pp']);
  assert.equal(o.missed, false);
  assert.equal(A.outcomeOf(pitch({ decision: 'rejected' })).missed, true);
  assert.equal(A.outcomeOf(pitch({ hindsight: null })).gap, 'N/A');
  const none = A.archiveFigures({
    total_decided: 0,
    accepted_count: 0,
    rejected_count: 0,
    hit_rate_pct: 0,
  });
  assert.equal(none.hitRate, null, 'a share of nothing is missing');
});

test('pitches are compared by what they have, two to five at a time', () => {
  const rows = A.compareRows([pitch(), pitch({ id: 'b', decision_rationale: 'Too dear.' })]);
  assert.ok(rows.every((r) => r.cells.length === 2));
  assert.ok(rows.some((r) => r.label === 'Excess return'));
  assert.ok(!rows.some((r) => r.label === 'Thesis'), 'a line nobody can fill is left out');
  assert.deepEqual(A.idsFrom('a, b,a,,<script>,c,d,e,f'), ['a', 'b', 'c', 'd', 'e']);
  assert.match(A.compareHref(['a', 'b', 'a']), /ids=a,b$/);
});

/* ── holdings on a narrow page ─────────────────────────────────────────── */

test('columns a narrow page leaves out are all in the row’s own details', () => {
  const src = read('src/components/org-trading/desk/Holdings.jsx');
  const heads = [...src.matchAll(/<th scope="col" className="[^"]*otd-wide">\s*([^<]+?)\s*</g)].map(
    (m) => m[1],
  );
  assert.equal(heads.length, 6);
  for (const label of heads) assert.ok(src.includes(`<Rest label="${label}">`), label);
  assert.match(src, /aria-expanded=\{on\}/);
});

test('an empty or loading part takes the room of its words, not a fixed tall box', () => {
  const rule = (file, selector) => {
    const css = read(file);
    const at = css.indexOf(`${selector} {`);
    assert.ok(at >= 0, `${selector} is in ${file}`);
    return css.slice(at, css.indexOf('}', at));
  };
  const tall = (body) => Number(body.match(/(?:^|[\s;{])(?:min-)?height:\s*(\d+)px/)?.[1] || 0);
  for (const [file, selector] of [
    ['src/app/(dashboard)/partner.css', '.ptr-preview-empty'],
    ['src/components/trading/mock-portfolio-chart.css', '.mpc-root'],
    ['src/components/trading/mock-portfolio-chart.css', '.mpc-error'],
  ])
    assert.ok(tall(rule(file, selector)) <= 120, `${selector} holds no tall empty box`);
  for (const file of ['PayoutsPanel', 'ReferralsPanel'])
    assert.match(
      read(`src/components/settings/${file}.jsx`),
      /<Skeleton /,
      `${file} loads in its own shape`,
    );
});

test('a section far longer than its neighbours stands on its own row', () => {
  const sonar = read('src/components/org/sonar/ReportsTab.jsx');
  assert.ok(
    sonar.indexOf('id="osp-archive"') > sonar.indexOf('</aside>'),
    'All reports follows the two columns',
  );
  const desk = read('src/components/org-trading/desk/TradingDesk.jsx');
  const row = desk.slice(desk.indexOf('tcc-row--60'), desk.indexOf('tcc-row--single'));
  assert.ok(!row.includes('<CoverageGaps'), 'the counts are not stacked under the flag queue');
});
