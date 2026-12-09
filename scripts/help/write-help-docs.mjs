/**
 * Writes the generated Help Center audit docs from the live content (Dec 2026):
 *   docs/help-center/ARTICLE_CONTENT_AUDIT.md, INTERNAL_LINKING_MAP.md,
 *   USER_DOCUMENTATION_COVERAGE.md, PARTNER_DOCUMENTATION_COVERAGE.md
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/help/write-help-docs.mjs [before.json]
 */
import fs from 'node:fs';
import { inventory, stats } from './help-inventory.mjs';
import { USER_ARTICLES, PARTNER_ARTICLES, USER_CATEGORIES, PARTNER_CATEGORIES } from '../../src/lib/help-center-content.js';

const rows = inventory();
const before = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : null;
const yn = (b) => (b ? 'Yes' : 'No');
const pipe = (s) => String(s).replace(/\|/g, '/');
const OUT = 'docs/help-center';
fs.mkdirSync(OUT, { recursive: true });

function statLine(label, r) {
  const s = stats(r);
  return `| ${label} | ${s.articles} | ${s.words.toLocaleString()} | ${s.avg} | ${s.median} | ${s.inline} | ${s.related} |`;
}

/* ── Audit ── */
let a = `# Help Center article content audit\n\nGenerated from \`src/lib/help-center-content.js\` by \`scripts/help/write-help-docs.mjs\` (December 2026). Counts are recomputed from the current branch, not carried over from earlier audits.\n\n`;
a += `## How to read this\n\n- **Words / minutes:** visible text, at 220 words a minute.\n- **Inline links:** links to other Help Center articles in the body, outside the Related articles list. **Related:** links inside Related articles.\n- **Steps / prerequisites / results / troubleshooting:** whether the article has a numbered procedure, a "Before you begin"-style section, a results section, and a troubleshooting section.\n- **Status** is a structural classification. Product accuracy needs code review; the articles reviewed against code in this pass are listed in CONTENT_EXPANSION_REPORT.md. Every other article is marked "not re-verified in this pass" there, not assumed accurate.\n\n`;
a += `## Totals\n\n| Set | Articles | Words | Average | Median | Inline links | Related links |\n|---|---|---|---|---|---|---|\n`;
if (before) {
  a += statLine('User, before', before.filter((r) => r.audience === 'user')) + '\n';
  a += statLine('Partner, before', before.filter((r) => r.audience === 'partner')) + '\n';
}
a += statLine('User, now', rows.filter((r) => r.audience === 'user')) + '\n';
a += statLine('Partner, now', rows.filter((r) => r.audience === 'partner')) + '\n\n';
a += `## By category\n\n| Audience | Category | Articles | Average words | Inline links | High priority |\n|---|---|---|---|---|---|\n`;
for (const [aud, cats] of [['user', USER_CATEGORIES], ['partner', PARTNER_CATEGORIES]]) {
  for (const c of cats) {
    const r = rows.filter((x) => x.audience === aud && x.category === c.title);
    const s = stats(r);
    a += `| ${aud} | ${pipe(c.title)} | ${s.articles} | ${s.avg} | ${s.inline} | ${r.filter((x) => x.priority === 'High').length} |\n`;
  }
}
a += `\n## Every article\n\n| Audience | Category | Title | Slug | Words | Min | Inline | Related | Sections | Steps | Prereq | Results | Troubleshooting | Status | Priority |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
for (const r of rows) {
  a += `| ${r.audience} | ${pipe(r.category)} | ${pipe(r.title)} | \`${r.slug}\` | ${r.words} | ${r.minutes} | ${r.inline} | ${r.related} | ${r.sections} | ${yn(r.steps)} | ${yn(r.prereq)} | ${yn(r.results)} | ${yn(r.trouble)} | ${r.status} | ${r.priority} |\n`;
}
fs.writeFileSync(`${OUT}/ARTICLE_CONTENT_AUDIT.md`, a);

/* ── Linking map ── */
const graph = {};
const inbound = {};
for (const [aud, arts] of [['user', USER_ARTICLES], ['partner', PARTNER_ARTICLES]]) {
  for (const [slug, art] of Object.entries(arts)) {
    const key = `${aud}/${slug}`;
    graph[key] = [...new Set([...art.content.matchAll(/href="\/help-center\/(user|partner)\/article\/([a-z0-9-]+)"/g)].map((m) => `${m[1]}/${m[2]}`))].filter((k) => k !== key);
    for (const t of graph[key]) inbound[t] = (inbound[t] || 0) + 1;
  }
}
let m = `# Help Center internal linking map\n\nGenerated from the article bodies (December 2026). Each row lists the distinct articles an article links to, and how many articles link to it. \`npm run check:help-links\` fails on any link to a missing article and warns when a substantive article has fewer than two inline links.\n\n## Orphans and thinly linked articles\n\nArticles no other article links to:\n\n`;
const orphans = Object.keys(graph).filter((k) => !inbound[k]);
m += orphans.length ? orphans.map((k) => `- \`${k}\``).join('\n') : '- None.';
m += `\n\n## Cross-audience links\n\n`;
const cross = Object.entries(graph).flatMap(([k, ts]) => ts.filter((t) => t.split('/')[0] !== k.split('/')[0]).map((t) => `- \`${k}\` → \`${t}\``));
m += cross.join('\n') || '- None.';
m += `\n\n## Every article\n\n| Article | Links out | Linked from | Destinations |\n|---|---|---|---|\n`;
for (const [k, ts] of Object.entries(graph)) m += `| \`${k}\` | ${ts.length} | ${inbound[k] || 0} | ${ts.map((t) => `\`${t}\``).join(', ')} |\n`;
fs.writeFileSync(`${OUT}/INTERNAL_LINKING_MAP.md`, m);

/* ── Coverage ── */
for (const [aud, cats, file] of [['user', USER_CATEGORIES, 'USER_DOCUMENTATION_COVERAGE.md'], ['partner', PARTNER_CATEGORIES, 'PARTNER_DOCUMENTATION_COVERAGE.md']]) {
  let c = `# ${aud === 'user' ? 'User' : 'Partner'} documentation coverage\n\nGenerated (December 2026). For each category: articles, and which workflow elements each has. See DOCUMENTATION_STYLE_GUIDE.md for the standard and CONTENT_EXPANSION_REPORT.md for gaps still open.\n\n`;
  for (const cat of cats) {
    const r = rows.filter((x) => x.audience === aud && x.category === cat.title);
    c += `## ${cat.title}\n\n${cat.description}\n\n| Article | Words | Steps | Troubleshooting | Inline links | Priority |\n|---|---|---|---|---|---|\n`;
    for (const x of r) c += `| ${pipe(x.title)} | ${x.words} | ${yn(x.steps)} | ${yn(x.trouble)} | ${x.inline} | ${x.priority} |\n`;
    c += '\n';
  }
  fs.writeFileSync(`${OUT}/${file}`, c);
}
console.log('written', rows.length, 'articles; orphans', orphans.length);
