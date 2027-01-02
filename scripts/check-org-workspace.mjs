/**
 * The council workspace (January 2, 2027): one row of key figures that folds away, and one
 * sidebar with three widths.
 *   node --no-warnings --test scripts/check-org-workspace.mjs
 * The preference rules run directly; the components render server-side through sucrase.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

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

const React = req('react');
const { renderToStaticMarkup } = req('react-dom/server');
const h = React.createElement;
const P = req(path.join(ROOT, 'src/lib/org-workspace/prefs.js'));
const W = req(path.join(ROOT, 'src/components/org/shared/useOrgWorkspace.js'));
const T = req(path.join(ROOT, 'src/components/org/shared/OrgPageTop.jsx'));
const { OrgKpi } = req(path.join(ROOT, 'src/components/org/shared/OrgKpi.jsx'));
const CC = req(path.join(ROOT, 'src/lib/org-command-center.js'));

function walk(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(jsx?|css)$/.test(e.name)) out.push(p);
  }
  return out;
}
const ORG = [
  'src/components/org',
  'src/components/org-trading',
  'src/app/(dashboard)/org-team-hub',
  'src/app/(dashboard)/org-trading',
  'src/app/(dashboard)/org-competitions',
  'src/app/(dashboard)/council-rankings',
].flatMap((d) => walk(d));
const SHARED = 'src/components/org/shared/';

/* ── Preferences ──────────────────────────────────────────────────── */

test('everything is shown until the reader says otherwise', () => {
  for (const v of ['', undefined, null, 'nonsense', '~', 'wide~x']) {
    assert.deepEqual(P.decodeWorkspace(v), { nav: 'expanded', hidden: [] }, String(v));
  }
  assert.equal(P.kpisShown(P.DEFAULT_WORKSPACE, 'grades'), true);
});

test('a choice survives the trip through the cookie, for one page at a time', () => {
  let w = P.withNav(P.DEFAULT_WORKSPACE, 'compact');
  w = P.withKpis(w, 'fund-analytics', false);
  w = P.withKpis(w, 'trading-desk', false);
  const back = P.workspaceFromCookies(`a=1; ${P.WORKSPACE_COOKIE}=${P.encodeWorkspace(w)}; b=2`);
  assert.deepEqual(back, w);
  assert.equal(P.kpisShown(back, 'fund-analytics'), false);
  assert.equal(P.kpisShown(back, 'grades'), true, 'another page keeps its own');
  assert.equal(P.kpisShown(P.withKpis(back, 'fund-analytics', true), 'fund-analytics'), true);
});

test('the cookie holds display words only, and nothing it does not know', () => {
  const dirty = P.sanitizeWorkspace({
    nav: 'admin',
    hidden: ['grades', 'grades', 'a@b.c', 'role=executive'],
    role: 'executive',
  });
  assert.deepEqual(dirty, { nav: 'expanded', hidden: ['grades'] });
  const all = P.encodeWorkspace({ nav: 'hidden', hidden: P.KPI_PAGES });
  assert.match(all, /^[a-z~.-]+$/, 'safe in a cookie without escaping');
  assert.ok(all.length < 400, 'small');
  for (const f of ['src/lib/org-workspace/prefs.js', `${SHARED}useOrgWorkspace.js`]) {
    assert.doesNotMatch(read(f), /supabase|fetch\(|orgRole|permission_|localStorage/, f);
  }
});

test('one choice for every page, and a page can still differ', () => {
  const off = P.withKpisEverywhere(P.withKpis(P.DEFAULT_WORKSPACE, 'grades', false), false);
  assert.equal(P.kpisByDefault(off), false);
  for (const p of P.KPI_PAGES) assert.equal(P.kpisShown(off, p), false, p);
  const one = P.withKpis(off, 'trading-desk', true);
  const back = P.decodeWorkspace(P.encodeWorkspace(one));
  assert.deepEqual(back, one);
  assert.equal(P.kpisShown(back, 'trading-desk'), true);
  assert.equal(P.kpisShown(back, 'grades'), false);
  assert.equal(P.kpisShown(P.withKpis(back, 'trading-desk', false), 'trading-desk'), false);
  assert.equal(P.withNav(back, 'compact').open.length, 1, 'the sidebar leaves it alone');
  assert.deepEqual(P.withKpisEverywhere(back, true), P.DEFAULT_WORKSPACE);
  const all = P.encodeWorkspace({ nav: 'expanded', open: P.KPI_PAGES });
  assert.match(all, /^[a-z~.-]+$/);
  assert.ok(all.length < 400);
  for (const bad of ['expanded~~open.nope', 'expanded~~', 'expanded~x~shut.grades', '~~open'])
    assert.doesNotThrow(() => P.kpisShown(P.decodeWorkspace(bad), 'grades'), bad);
  assert.equal(P.kpisShown(P.decodeWorkspace('expanded~~shut.grades'), 'grades'), true);
});

/* ── The row of figures ───────────────────────────────────────────── */

const top = (props = {}, workspace = P.DEFAULT_WORKSPACE) =>
  renderToStaticMarkup(
    h(
      W.OrgWorkspaceContext.Provider,
      { value: workspace },
      h(
        T.OrgPageTop,
        { page: 'trading-desk', label: 'Fund figures', ...props },
        h(OrgKpi, { label: 'Fund value' }, '$240,050.00'),
        h(OrgKpi, { label: 'Return', tone: 'pos' }, '+46.73%'),
        h(OrgKpi, { label: 'Cap', na: true }, 'N/A'),
      ),
    ),
  );

test('shown: the toggle says so and points at the row it controls', () => {
  const html = top();
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, />Hide figures</);
  const id = html.match(/aria-controls="([^"]+)"/)[1];
  assert.ok(html.includes(`id="${id}"`));
  assert.match(html, /role="list" aria-label="Fund figures"/);
  assert.equal((html.match(/role="listitem"/g) || []).length, 3);
});

test('folded: the toggle and the actions stay, and the figures stay mounted', () => {
  const html = top(
    { actions: h('button', null, 'Add position') },
    { nav: 'expanded', hidden: ['trading-desk'] },
  );
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, />Show figures</);
  assert.match(html, />Add position</);
  assert.match(html, /class="okpi is-folded"/);
  assert.match(html, /\$240,050\.00/, 'nothing is fetched again when it opens');
});

test('the choice for every page is offered only where a page differs from the rest', () => {
  assert.doesNotMatch(top(), /on every page/);
  assert.match(top({}, { nav: 'expanded', hidden: ['trading-desk'] }), />Hide on every page</);
  assert.match(
    top({}, { nav: 'expanded', hidden: [], open: ['trading-desk'] }),
    />Show on every page</,
  );
});

test('a warning takes the place of the folded figures, and only then', () => {
  assert.doesNotMatch(top({ alert: '2 open breaches' }), /2 open breaches/);
  assert.match(
    top({ alert: '2 open breaches' }, { nav: 'expanded', hidden: ['trading-desk'] }),
    /otop__alert.*2 open breaches/,
  );
  for (const f of [
    'src/components/org/fund-analytics/FundAnalytics.jsx',
    'src/components/org-trading/desk/TradingDesk.jsx',
    'src/components/org/compliance/CompliancePage.jsx',
  ])
    assert.match(read(f), /\balert=\{/, f);
  assert.match(
    read('src/components/org/command-center/canvas/CommandCanvas.jsx'),
    /!kpisShown && canManage && breaches > 0/,
  );
});

test('one row at every size, and no space left when it is folded', () => {
  const css = read(`${SHARED}org-workspace.css`);
  const rule = (sel) => css.slice(css.indexOf(`\n${sel} {`)).match(/\{([^}]*)\}/)[1];
  assert.match(rule('.okpi__row.ds-smetrics.ds-smetrics'), /flex-wrap: nowrap/);
  assert.match(rule('.okpi__scroll'), /overflow-x: auto/);
  assert.match(rule('.okpi.is-folded'), /grid-template-rows: minmax\(0, 0fr\)/);
  assert.match(css, /\.okpi\.is-folded > \.okpi__clip \{\s*visibility: hidden/, 'not focusable');
  assert.doesNotMatch(rule('.okpi'), /padding|margin|min-height: [^0]/, 'room is inside the fold');
  assert.doesNotMatch(css, /grid-template-columns/, 'no breakpoint turns the row into a grid');
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /#[0-9a-f]{6}\b|\bwhite\b(?!-)/i, 'tokens only');
});

test('every council page uses the one strip, under a key the preference knows', () => {
  const used = new Set();
  for (const f of ORG) {
    if (f.startsWith(SHARED)) continue;
    const s = read(f);
    /* Jan 2 2027, phase II: figures inside a section or a dialog use the shared metric's analytical kind. The top of
       a page still has one way only. */
    for (const m of s.matchAll(/<SummaryMetrics\b[^>]*>/g))
      assert.match(m[0], /variant="analytical"/, f);
    assert.doesNotMatch(s, /className="[^"]*\bds-smetrics\b/, f);
    if (f.endsWith('.css')) {
      assert.doesNotMatch(s, /\.ds-smetrics\b|\.ds-smetric\b(?!__value)/, f);
      continue;
    }
    for (const m of s.matchAll(
      /<Org(?:PageTop|KpiStrip|KpiToggle|PageTopSkeleton)\s+page="([^"]+)"/g,
    ))
      used.add(m[1]);
  }
  for (const p of used) assert.ok(P.KPI_PAGES.includes(p), `unknown page ${p}`);
  for (const p of P.KPI_PAGES) assert.ok(used.has(p), `${p} is not used`);
});

test('the gap between two returns is in percentage points and is called excess return', () => {
  assert.equal(CC.fmtSignedPp(36.65), '+36.65 pp');
  assert.equal(CC.fmtSignedPp(-0.2), '-0.20 pp');
  assert.equal(CC.fmtSignedPp(null), 'N/A');
  for (const f of [
    'src/components/org/fund-analytics/FundAnalytics.jsx',
    'src/components/org/command-center/Sections.jsx',
  ]) {
    assert.match(read(f), /label="Excess return"/, f);
    assert.doesNotMatch(read(f), /label="Alpha"/, f);
  }
});

/* ── The sidebar ──────────────────────────────────────────────────── */

const side = read('src/components/org/TeamHubSidebar.jsx');
const shellCss = read('src/components/org/team-hub-shell.css');

test('three widths; a hidden sidebar leaves no column and one button to undo it', () => {
  assert.deepEqual(P.NAV_STATES, ['expanded', 'compact', 'hidden']);
  assert.match(side, /nav === 'hidden' \? \(\s*<div className="thub-reopen">/);
  assert.match(side, /aria-label="Show the sidebar"/);
  assert.match(shellCss, /\.thub-reopen \+ \.thub-main \{\s*padding-left: 0;/);
  assert.match(shellCss, /\.thub-side\.is-compact \{\s*flex-basis: 56px/);
});

test('compact keeps every name for screen readers and shows it on focus as well as hover', () => {
  assert.match(side, /onFocus: \(e\) => showTip/);
  assert.match(side, /onMouseEnter: \(e\) => showTip/);
  const names = shellCss.match(/\.is-compact :is\([^)]*thub-item__label\) \{([^}]*)\}/)[1];
  assert.doesNotMatch(names, /display: none|visibility: hidden/);
  assert.match(side, /aria-current=\{active \? 'page' : undefined\}/);
});

test('small screens get a dialog with the same list, not a column', () => {
  assert.match(side, /<Modal[\s\S]*?placement="side"[\s\S]*?\{listFor\('panel'\)\}\s*<\/Modal>/);
  assert.match(side, /aria-haspopup="dialog"/);
  assert.match(
    shellCss,
    /@media \(max-width: 900px\)[\s\S]*\.thub-side,\s*\.thub-reopen \{\s*display: none/,
  );
});

test('the server reads the choice for the first paint in every council layout', () => {
  for (const f of ['app/(dashboard)/org-team-hub/layout.js', 'components/org/OrgShell.js']) {
    const s = read(`src/${f}`);
    assert.match(s, /<TeamHubShell[^>]* workspace=\{readWorkspace\(\)\}/, f);
    assert.doesNotMatch(s, /'use client'/, f);
  }
  for (const d of ['org-trading', 'org-competitions', 'council-rankings', 'professional']) {
    const s = read(`src/app/(dashboard)/${d}/layout.js`);
    assert.match(s, /<OrgShell/, d);
    assert.doesNotMatch(s, /'use client'/, d);
  }
  const gate = read('src/app/(dashboard)/org-team-hub/layout.js');
  assert.match(gate, /getCurrentOrgMember/, 'membership is still decided on the server');
  assert.match(gate, /redirect\('\/home'\)/);
});
