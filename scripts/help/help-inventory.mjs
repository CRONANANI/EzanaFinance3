/**
 * Help Center inventory (Dec 2026): counts every article from the live content module
 * and writes the metrics tables used by docs/help-center/*.md.
 *   node --no-warnings scripts/help/help-inventory.mjs [--json]
 */
import { USER_CATEGORIES, USER_ARTICLES, PARTNER_CATEGORIES, PARTNER_ARTICLES } from '../../src/lib/help-center-content.js';

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const words = (html) => (text(html).match(/\S+/g) || []).length;

function split(html) {
  const i = html.search(/<h3>\s*Related (articles|reading)\s*<\/h3>/i);
  if (i < 0) return { body: html, related: '' };
  const rest = html.slice(i);
  const j = rest.slice(5).search(/<h3>/i);
  return { body: html.slice(0, i) + (j >= 0 ? rest.slice(j + 5) : ''), related: j >= 0 ? rest.slice(0, j + 5) : rest };
}

export function measure(audience, slug, a, category) {
  const html = typeof a.content === 'string' ? a.content : '';
  const { body, related } = split(html);
  const linkRe = /href="\/help-center\/(user|partner)\/article\/([a-z0-9-]+)/g;
  const inline = [...body.matchAll(linkRe)].length;
  const rel = [...related.matchAll(linkRe)].length;
  const h3 = [...html.matchAll(/<h3>(.*?)<\/h3>/g)].map((m) => text(m[1]).toLowerCase());
  const w = words(html);
  const has = (re) => h3.some((h) => re.test(h));
  const steps = /<ol>/.test(html);
  const prereq = has(/before you|prerequisite|what you need|requirements/);
  const results = has(/what you.?ll see|understanding|reading|results|what happens/);
  const trouble = has(/troubleshoot|problem|fix|not working|common issues/);
  let status;
  if (w < 250) status = 'Accurate but insufficiently detailed (short)';
  else if (!steps && !/overview|explained|what|understanding|guidelines|policy|faq|troubleshoot|fixing|introduction|integrity|methodology|disclosures|levels|terms/i.test(a.title)) status = 'Missing important procedures';
  else if (inline < 2) status = 'Missing internal links';
  else status = 'Structurally complete';
  const priority = w < 250 || (!steps && inline < 2) ? 'High' : inline < 2 || !trouble ? 'Medium' : 'Low';
  return {
    audience, slug, title: a.title, category, words: w, minutes: Math.max(1, Math.round(w / 220)), inline, related: rel,
    sections: h3.length, steps, prereq, results, trouble, status, priority,
  };
}

export function inventory() {
  const rows = [];
  for (const [audience, cats, arts] of [['user', USER_CATEGORIES, USER_ARTICLES], ['partner', PARTNER_CATEGORIES, PARTNER_ARTICLES]]) {
    for (const c of cats) for (const e of c.articles) if (arts[e.slug]) rows.push(measure(audience, e.slug, arts[e.slug], c.title));
  }
  return rows;
}

export function stats(rows) {
  const ws = rows.map((r) => r.words).sort((a, b) => a - b);
  const median = ws.length ? (ws.length % 2 ? ws[(ws.length - 1) / 2] : (ws[ws.length / 2 - 1] + ws[ws.length / 2]) / 2) : 0;
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  return { articles: rows.length, words: sum('words'), avg: Math.round(sum('words') / (rows.length || 1)), median, inline: sum('inline'), related: sum('related') };
}

if (process.argv[1]?.endsWith('help-inventory.mjs')) {
  const rows = inventory();
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows));
  else for (const a of ['user', 'partner']) console.log(a, stats(rows.filter((r) => r.audience === a)));
}
