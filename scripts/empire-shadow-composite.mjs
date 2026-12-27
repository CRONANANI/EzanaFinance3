#!/usr/bin/env node
/**
 * Prints the composite under every shadow variant. Read only; writes nothing.
 *   node --import ./scripts/register-empire-loader.mjs scripts/empire-shadow-composite.mjs export.json [year]
 * export.json: { raw: [[iso3, metric_id, year, value], ...], map: [dimension_metric_map rows] }
 */
import { readFileSync } from 'node:fs';
import { VARIANTS, shadowComposite } from '../src/lib/empire/shadow-composite.js';
import { spearman } from '../src/lib/empire/shadow-analysis.js';

const [file, y = '2024'] = process.argv.slice(2);
if (!file) {
  console.error(
    'usage: node --import ./scripts/register-empire-loader.mjs scripts/empire-shadow-composite.mjs export.json [year]',
  );
  process.exit(1);
}
const d = JSON.parse(readFileSync(file, 'utf8'));
const raw = d.raw.map(([iso3, metricId, year, value]) => ({
  iso3,
  metricId,
  year,
  value: Number(value),
}));
const FOCUS = ['USA', 'CHN', 'IND', 'JPN', 'DEU', 'GBR', 'FRA', 'RUS', 'IRL', 'CHE'];
const year = Number(y);
const run = (id, yr) => shadowComposite({ raw, map: d.map, year: yr }, id);
const scores = (r) => new Map(r.ranked.map((x) => [x.iso, x.score]));
const base = scores(run('current', year));
const table = {};
for (const id of Object.keys(VARIANTS)) {
  const r = run(id, year);
  const at = (iso) => {
    const x = r.ranked.find((q) => q.iso === iso);
    return x ? `${x.rank} (${x.score.toFixed(1)}, ${x.present}/${x.of})` : 'unranked';
  };
  const prev = run(id, year - 1);
  const pr = new Map(prev.ranked.map((x) => [x.iso, x.rank]));
  const moves = r.ranked.filter((x) => pr.has(x.iso)).map((x) => Math.abs(x.rank - pr.get(x.iso)));
  table[id] = {
    ranked: r.ranked.length,
    vsCurrent: spearman(base, scores(r))?.toFixed(3),
    meanRankMove: (moves.reduce((a, b) => a + b, 0) / moves.length).toFixed(1),
    top10: r.ranked
      .slice(0, 10)
      .map((x) => x.iso)
      .join(' '),
    ...Object.fromEntries(FOCUS.map((iso) => [iso, at(iso)])),
  };
}
console.log(JSON.stringify(table, null, 2));
if (process.argv.includes('--dims'))
  for (const id of Object.keys(VARIANTS)) {
    const r = run(id, year);
    console.log(`\n${id}\ndimension\t${FOCUS.join('\t')}`);
    for (const [dim, m] of r.dims)
      console.log([dim, ...FOCUS.map((i) => m.get(i)?.toFixed(0) ?? 'N/A')].join('\t'));
  }
