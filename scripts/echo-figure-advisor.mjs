#!/usr/bin/env node
/**
 * Which chart for this finding? Ask before writing a figure block.
 *
 *   npm run echo:figure -- --intent compare-context --items 9 --context
 *   npm run echo:figure -- --intent trend --observations 12
 *   npm run echo:figure -- --intents            the list of intentions
 *   npm run echo:figure -- --list               every chart, its fields and its size
 *
 * Options: --intent --structure --items --observations --units single|mixed --completeness 0..1
 *          --context --negative --alike --unsourced --not-comparable
 * Same rules the site uses (src/lib/echo/figures/select.js). No model, no network.
 */
import { FIGURE_REGISTRY, INTENTS, figureEntry } from '../src/lib/echo/figures/registry.js';
import { selectFigure } from '../src/lib/echo/figures/select.js';

const args = process.argv.slice(2);
const has = (k) => args.includes(`--${k}`);
const get = (k) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? undefined : args[i + 1];
};
const num = (k) => (get(k) === undefined ? undefined : Number(get(k)));

if (has('list')) {
  for (const f of FIGURE_REGISTRY.values()) {
    if (f.legacy) continue;
    console.log(`${f.id.padEnd(20)} ${f.name} (${f.min} to ${f.max})`);
    console.log(`  answers: ${Object.keys(f.intents).join(', ')}`);
    console.log(
      `  needs: ${f.required.join(', ')}; reads: ${f.optional.join(', ') || 'nothing else'}`,
    );
  }
  process.exit(0);
}
if (has('intents') || !INTENTS[get('intent')]) {
  console.log('Intentions (--intent):');
  for (const [k, v] of Object.entries(INTENTS)) console.log(`  ${k.padEnd(18)}${v}`);
  process.exit(has('intents') ? 0 : 1);
}
const result = selectFigure({
  intent: get('intent'),
  structure: get('structure'),
  items: num('items'),
  observations: num('observations'),
  units: get('units'),
  completeness: num('completeness'),
  context: has('context'),
  negative: has('negative'),
  alike: has('alike'),
  sourced: !has('unsourced'),
  comparable: !has('not-comparable'),
});
if (!result.choice) console.log(result.advice);
result.ranked.slice(0, 4).forEach((r, i) => {
  const e = figureEntry(r.id);
  console.log(`${i ? '   ' : 'USE'} ${r.id.padEnd(20)} ${r.score.toFixed(3)}  ${e.name}`);
  if (!i)
    console.log(
      `      needs: ${e.required.join(', ')}; reads: ${e.optional.join(', ') || 'nothing else'}; ${e.min} to ${e.max} items`,
    );
});
const close = result.rejected.filter((r) => figureEntry(r.id).intents[get('intent')]);
if (close.length) {
  console.log('Ruled out by the data:');
  for (const r of close) console.log(`    ${r.id.padEnd(20)} ${r.reason}`);
}
