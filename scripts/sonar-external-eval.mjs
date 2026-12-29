/**
 * Questions written by someone else, frozen and then run once (src/lib/sonar/engine/eval/routing/external.js).
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/sonar-external-eval.mjs <file.json> --freeze
 *   ... <file.json> --run <fingerprint> [--misses]
 *
 * Rules only: no model and no network, so it costs nothing. Misses are printed only when asked for. Whoever reads them
 * and then changes the reading has used the set up.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
  TARGET,
  asCase,
  checkExternal,
  gradeMethods,
} from '../src/lib/sonar/engine/eval/routing/external.js';
import { measureSet } from '../src/lib/sonar/engine/eval/routing/sets.js';
import { routeQuestion } from '../src/lib/sonar/engine/eval/routing/run.js';
import { capabilitiesFor } from '../src/lib/sonar/semantic/resolve-intent.js';
import { range } from '../src/lib/sonar/semantic/stage-c-shadow.js';

const [file, mode, given] = process.argv.slice(2);
const stop = (m) => {
  console.error(m);
  process.exit(1);
};
if (!file || !['--freeze', '--run'].includes(mode)) stop('Give a file and --freeze or --run.');
const set = JSON.parse(readFileSync(file, 'utf8'));
const c = checkExternal(set);
if (!c.ok) stop(c.errors.slice(0, 40).join('\n'));
if (mode === '--freeze') {
  console.log(
    JSON.stringify(
      {
        id: set.id,
        questions: set.cases.length,
        left_out: c.left_out.length,
        fingerprint: c.fingerprint,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}
if (given !== c.fingerprint) stop('The questions are not the ones that were frozen.');
const out = `docs/sonar/evaluation/external-${set.id}.json`;
if (existsSync(out)) stop(`${out} exists: this set has had its only run.`);
const skip = new Set(c.left_out.map((d) => d.q));
const cases = set.cases.filter((k) => !skip.has(k.q));
const { latencyMs: _, missed, ...m } = measureSet(cases.map(asCase));
const methods = cases.map((k) => {
  const r = routeQuestion(asCase(k)).reading;
  return gradeMethods(k, capabilitiesFor([r.primary, ...(r.secondary || [])].filter(Boolean)));
});
const tally = (id) => {
  const v = methods.map((x) => x[id]).filter((x) => x != null);
  return { ok: v.filter(Boolean).length, n: v.length };
};
const result = {
  set: set.id,
  independent: true,
  author: set.author,
  fingerprint: c.fingerprint,
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  ran: new Date().toISOString(),
  mode: 'rules only',
  left_out: c.left_out.length,
  target: TARGET,
  primaryRange: range(m.primaryObjective.ok, m.primaryObjective.n),
  ...m,
  requiredMethods: tally('required'),
  prohibitedMethodsAvoided: tally('prohibited'),
};
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
if (process.argv.includes('--misses')) console.log(missed);
