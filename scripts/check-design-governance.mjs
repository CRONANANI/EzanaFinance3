#!/usr/bin/env node
/**
 * Design rules that kept being broken, checked at the shared piece instead of page by page.
 * Rules: docs/EZANA_DESIGN_SYSTEM.md. Cards have their own guard (check-card-borders.mjs), and so
 * do brand colours and radii (check-branding.mjs) and page margins (check-page-canvas.mjs).
 *
 *   node scripts/check-design-governance.mjs            check
 *   node scripts/check-design-governance.mjs --update   rewrite the baseline (it may only shrink)
 *
 * The baseline (scripts/design-baseline.json) lists files that still draw their own search field or
 * figure strip from before the shared ones existed. A file that is not on it may not add one.
 */
import fs from 'node:fs';
import path from 'node:path';

const SKIP = /_legacy|\.legacy\.|node_modules|src\/app\/dev\//;
const walk = (dir, ext, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.posix.join(dir, e.name);
    if (SKIP.test(p)) continue;
    if (e.isDirectory()) walk(p, ext, out);
    else if (ext.test(e.name)) out.push(p);
  }
  return out;
};
const read = (p) => fs.readFileSync(p, 'utf8');
const fails = [];
const fail = (rule, where) => fails.push(`${rule}: ${where}`);
const BASELINE = 'scripts/design-baseline.json';
const baseline = JSON.parse(read(BASELINE));

/* ── The shared pieces themselves ── */
const ds = read('src/components/ds/ds.css').replace(/\/\*[\s\S]*?\*\//g, '');
const body = (css, sel) => {
  const i = css.indexOf(`\n${sel} {`);
  return i < 0 ? '' : css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
};
if (/background|border|box-shadow/.test(body(ds, '.ds-smetric')) || !body(ds, '.ds-smetric'))
  fail('A summary figure has no fill, outline or shadow', 'ds.css .ds-smetric');
for (const s of ['.ds-btn--primary:hover', '.ds-btn--danger:hover'])
  if (/transform|box-shadow|gradient/.test(body(ds, s)))
    fail('A button does not lift, glow or shine on hover', `ds.css ${s}`);
if (!/background-size: var\(--ds-caret-w\) 1\.15em !important/.test(ds))
  fail('The search caret must hold its size, or the field turns black on a light page', 'ds.css');
const dd = read('src/styles/ez-dropdown.css').replace(/\/\*[\s\S]*?\*\//g, '');
if (/--ezdd-menu-bg:[^;]*transparent/.test(dd) || /backdrop-filter/.test(body(dd, '.ezdd-menu')))
  fail('A dropdown menu is solid', 'ez-dropdown.css .ezdd-menu');

/* ── Every return heat map on one colour scale ── */
for (const f of [
  'src/components/company-research/StockHeatmap.jsx',
  'src/components/company-research/SectorReturnHeatmap.jsx',
  'src/components/home/PerformanceHeatmap.jsx',
  'src/components/research/company/IndustryTreemap.jsx',
])
  if (!read(f).includes('returnTileFill')) fail('Return heat maps use returnTileFill', f);

/* ── Stylesheets ── */
/* Dark surfaces of their own, the public site, and Echo keep their own treatment. */
const OWN_SURFACE =
  /landing|marketing|pricing|market-analysis|\/sonar\/|sonar-|ezana-echo|\/echo|mobile-nav|mobile-responsive|context-menu|lightswind|ezana-api/;
/* Pieces of a progress bar, and choice tiles that are themselves the buttons. */
const NOT_A_SWITCH = /\.(pl-seg|cds-mix-seg|ot-seg|bs-seg)$/;
const seeThrough = /rgba\([^)]*,\s*0?\.\d+\s*\)|,\s*transparent\s*\)/;
for (const f of walk('src', /\.css$/)) {
  if (OWN_SURFACE.test(f)) continue;
  const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const bg = m[2].match(/(?:^|[;\s])background(?:-color)?:\s*([^;]+)/)?.[1];
    if (!bg) continue;
    for (const raw of m[1].split(',')) {
      const sel = raw.trim();
      if (/:(hover|focus|active)|\.is-|\[aria|\[data|::/.test(sel)) continue;
      const where = `${f} ${sel}`;
      if (NOT_A_SWITCH.test(sel)) continue;
      if (/-(seg|segmented|segments|toggle-group|billing-toggle|tabs)$/.test(sel)) {
        if (!/^(none|transparent|inherit|var\(--bg-primary\)|var\(--app-bg\))/.test(bg))
          fail('A switch has no track behind it', where);
      } else if (/(^|\s)(th|thead|thead tr|thead th)$/.test(sel) && !/tbody/.test(sel)) {
        if (
          !/^(none|transparent|inherit|var\(--(bg-primary|app-bg|dsc-bg|cwh-bg|gx-head|ezana-green-fill))/.test(
            bg,
          )
        )
          fail('A table heading sits on the page, not on grey', where);
      } else if (/-(menu|dropdown|listbox)$/.test(sel) && seeThrough.test(bg)) {
        fail('A menu is solid', where);
      }
    }
  }
}

/* ── New search fields and figure strips use the shared ones ── */
const SHARED = /src\/components\/(ds|dashboard\/kit)\//;
const found = { searchFields: [], metricStrips: [] };
for (const f of walk('src', /\.jsx?$/)) {
  if (SHARED.test(f)) continue;
  const code = read(f);
  if (/<input\b[^>]*(type="search"|placeholder="Search)/s.test(code)) found.searchFields.push(f);
  if (/className="[^"]*\b[\w-]*(kpi|stat|metric)-?(card|tile|strip|grid|row)\b/i.test(code))
    found.metricStrips.push(f);
}
const update = process.argv.includes('--update');
const TELL = {
  searchFields: 'Use SearchCombo (dashboard kit) or Input from the ds library for a search field',
  metricStrips: 'Use SummaryMetrics for a row of figures',
};
for (const k of Object.keys(found)) {
  for (const f of found[k]) if (!baseline[k].includes(f)) fail(TELL[k], f);
  if (update) baseline[k] = baseline[k].filter((f) => found[k].includes(f));
}
if (update) fs.writeFileSync(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`);

/* ── The rules are where a new session will find them ── */
const claude = read('CLAUDE.md');
for (const t of [
  '## Mandatory Ezana UI/UX and Design System Protocol',
  'docs/EZANA_DESIGN_SYSTEM.md',
])
  if (!claude.includes(t)) fail('CLAUDE.md points every session at the design system', t);

if (fails.length) {
  console.error(`Design rules broken (docs/EZANA_DESIGN_SYSTEM.md):\n  ${fails.join('\n  ')}`);
  process.exit(1);
}
console.log('Design rules hold: figures, buttons, switches, tables, menus, search and heat maps.');
