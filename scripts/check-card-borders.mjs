/**
 * Component cards stay borderless (docs/EZANA_DESIGN_SYSTEM.md, section 4).
 *   npm run lint:cards            fails when a content container has a full outline or a shadow
 *   npm run lint:cards -- --list  prints every rule it looks at
 *
 * It walks the imports of every page to find the stylesheets the app really loads, reads each rule
 * and fails a full `border`, or an outer `box-shadow`, on a selector whose last class is a content
 * container. Controls, overlays, rows and chart marks are not containers and are recognised by
 * name (CONTROL below). A container that needs its line for a functional reason is listed with the
 * reason in scripts/card-border-exceptions.json. Add to that list only for one of the reasons the
 * design system allows; "it looks better" is not one.
 */
import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

const ROOT = process.cwd();
const EXCEPTIONS = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'scripts/card-border-exceptions.json'), 'utf8'),
);
const allowed = new Set(Object.values(EXCEPTIONS.classes).flat());

/* Public, editorial, sign-in and navigation surfaces are outside the dashboard design system. */
const OUTSIDE =
  /landing|pricing|\/about|marketing|\/auth\/|testimonials|ezana-echo|components\/echo|nav-|navigation|unified-nav|mobile-nav|NavDial|nav-dial|Layout\/|help-center|web-only|emails?|features-section|footer-section|legal|terms|privacy|fonts\.css|context-menu|ez-dropdown|sonar\/companion|judge|capture|newsletter|organizations\/|hero-|device|ezana-api|onboarding|account-locked|account\/reactivate|competitions\/\[slug\]/i;

/* Names of controls, overlays, rows, marks and states: these may carry a line. */
const CONTROL =
  /(btn|button|input|search|select|chip|pill|tag|badge(?!-card)|toggle|tab(?!le)|avatar|menu|dropdown|popover|popup|modal|dialog|toast|tooltip|\btip|drawer|sheet|overlay|kbd|check|radio|switch|dot|thumb|swatch|skel|field|textarea|slider|knob|legend|pager|page-?num|step|marker|pin|ring|spinner|cursor|handle|logo|icon|flag|bubble|node|key\b|seg|act\b|action|filter|sort|link(?!-card)|cta|cell|day|crumb|composer|editor|dropzone|upload(?!er)|crop|range|track|bar\b|fill|line|dash(?!board)|rule|divider|focus|hover|active|selected|::|svg|path|circle|rect|recharts|leaflet|mapbox|maplibre|cal-|photo|img|image|iframe|canvas|globe|map\b|warn|error|alert|close|\btd\b|\bth\b|\btr\b)/i;

const isLine = (v) =>
  /\b(\d*\.?\d+(px|rem|em)|thin|medium)\b/.test(v) &&
  /solid|dashed|dotted|double/.test(v) &&
  !/\btransparent\b/.test(v) &&
  !/^0/.test(v);
const isShadow = (v) => v !== 'none' && !/^(inset|var\(--(srb-shadow|snr-soft))/.test(v.trim());

function files(dir, test, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, test, out);
    else if (test(p)) out.push(p);
  }
  return out;
}
const asFile = (p) =>
  [p, `${p}.js`, `${p}.jsx`, `${p}.mjs`, `${p}/index.js`, `${p}/index.jsx`].find(
    (q) => fs.existsSync(q) && fs.statSync(q).isFile(),
  );
function resolve(from, spec) {
  if (spec.startsWith('@/')) return asFile(path.join(ROOT, 'src', spec.slice(2)));
  if (spec.startsWith('.')) return asFile(path.resolve(path.dirname(from), spec));
  return spec.startsWith('app-legacy/') ? asFile(path.join(ROOT, spec)) : null;
}
export function loadedStylesheets() {
  const seen = new Set();
  const stack = files(
    path.join(ROOT, 'src/app'),
    (p) => /\.jsx?$/.test(p) && !/[\\/](api|dev)[\\/]/.test(p),
  );
  while (stack.length) {
    const f = stack.pop();
    if (!f || seen.has(f)) continue;
    seen.add(f);
    const re = f.endsWith('.css')
      ? /@import\s+(?:url\()?['"]([^'"]+)['"]/g
      : /(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g;
    for (const m of fs.readFileSync(f, 'utf8').matchAll(re)) stack.push(resolve(f, m[1]));
  }
  return [...seen].filter((f) => f.endsWith('.css')).map((f) => path.relative(ROOT, f));
}

/** Rules in one stylesheet that draw a full outline or an outer shadow on a content container. */
export function boxedContainers(css, file = '') {
  const hits = [];
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent.type === 'atrule' && /keyframes/.test(rule.parent.name)) return;
    let why = null;
    rule.each((d) => {
      if (d.type !== 'decl') return;
      if (d.prop === 'border') why = isLine(d.value) ? 'border' : why === 'border' ? null : why;
      if (d.prop === 'box-shadow' && isShadow(d.value)) why ??= 'box-shadow';
    });
    if (!why) return;
    for (const sel of rule.selectors) {
      const last = sel
        .replace(/:(where|not)\((?:[^()]|\([^()]*\))*\)/g, '')
        .trim()
        .split(/\s+|>|\+|~/)
        .filter(Boolean)
        .pop();
      const classes = [...(last || '').matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
      if (!classes.length || CONTROL.test(last) || classes.some((c) => allowed.has(c))) continue;
      hits.push({ file, line: rule.source.start.line, selector: sel.replace(/\s+/g, ' '), why });
      break;
    }
  });
  return hits;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve('scripts/check-card-borders.mjs')
) {
  const sheets = loadedStylesheets().filter((f) => !OUTSIDE.test(f));
  const hits = sheets.flatMap((f) =>
    boxedContainers(fs.readFileSync(path.join(ROOT, f), 'utf8'), f),
  );
  for (const h of hits) console.log(`${h.file}:${h.line}  ${h.selector}  (${h.why})`);
  if (hits.length) {
    console.error(
      `\n✖ ${hits.length} component card(s) with an outline or shadow. Cards are borderless: use a heading and space (docs/EZANA_DESIGN_SYSTEM.md, section 4).`,
    );
    process.exit(1);
  }
  console.log(`✔ Component cards are borderless in ${sheets.length} loaded stylesheets`);
}
