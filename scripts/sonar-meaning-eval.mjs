/**
 * Routing by rules and by meaning on the fixed question sets, from scores measured once with the
 * production embedder. No network, no model.
 *   node --import ./scripts/register-sonar-loader.mjs scripts/sonar-meaning-eval.mjs [set] [detail]
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { NEXT_SETS, SCORED_SETS } from '../src/lib/sonar/engine/eval/routing/capability-scores.js';
import { routeQuestion } from '../src/lib/sonar/engine/eval/routing/run.js';
import { companiesNamed } from '../src/lib/sonar/semantic/companies-named.js';
import { MATCHABLE, matchOf } from '../src/lib/sonar/semantic/capability-match.js';
import { interpretationOf } from '../src/lib/sonar/semantic/interpretation.js';
import { entitiesOf, resolveIntent } from '../src/lib/sonar/semantic/resolve-intent.js';

export const SCORES = new URL(
  '../docs/sonar/evaluation/capability-scores-2026-12-28.json',
  import.meta.url,
);
/* The same embedder and descriptions, measured a day later with two more sets (and the prepared descriptions, whose
   columns come last and are not read here). */
export const SCORES_NEXT = new URL(
  '../docs/sonar/evaluation/capability-scores-next-2026-12-29.json',
  import.meta.url,
);
const kept = (set = null) =>
  JSON.parse(readFileSync(set in SCORED_SETS || !set ? SCORES : SCORES_NEXT, 'utf8'));

export async function evaluate(set, scores = kept(set)) {
  const rows = [];
  for (const [i, k] of NEXT_SETS[set].entries()) {
    const r = routeQuestion(k);
    if (r.entity === 'portfolio') {
      rows.push({ k, rules: r.reading, now: r.reading });
      continue;
    }
    const raw = scores.rows[`${set}:${i}`].map((v) => v / 1e4);
    const similar = Object.fromEntries(
      scores.capabilities.slice(0, MATCHABLE.length).map((id, j) => [id, raw[j]]),
    );
    const now = await resolveIntent(r.question, r.reading, {
      match: matchOf(similar, { entities: entitiesOf(r.reading) }),
      companies: companiesNamed(r.question),
      env: {},
    });
    rows.push({ k, rules: r.reading, now });
  }
  const right = (k, x) =>
    k.primary.includes(x.primary || 'general') &&
    k.also.every((a) => [x.primary, ...x.secondary].includes(a));
  return {
    rows,
    n: rows.length,
    rules: rows.filter((r) => right(r.k, r.rules)).length,
    withMeaning: rows.filter((r) => right(r.k, r.now)).length,
    lost: rows.filter((r) => right(r.k, r.rules) && !right(r.k, r.now)).map((r) => r.k.q),
    /* Stage C is off. This is how often it would be asked if it were on, by reason. */
    wouldAskModel: rows.reduce((o, r) => {
      const why = r.now.resolution?.modelReason;
      return why ? { ...o, [why]: (o[why] || 0) + 1 } : o;
    }, {}),
    /* Asked although the answer without it was right. */
    askedWhenRight: rows.filter((r) => r.now.resolution?.modelReason && right(r.k, r.now)).length,
    /* Wrong and said without any sign of doubt (semantic/interpretation.js). */
    sureAndWrong: rows.filter((r) => !right(r.k, r.now) && interpretationOf(r.now)?.confident)
      .length,
    sureAndWrongByRules: rows.filter(
      (r) => !right(r.k, r.rules) && interpretationOf(r.rules)?.confident,
    ).length,
    missed: rows
      .filter((r) => !right(r.k, r.now))
      .map((r) => ({
        q: r.k.q,
        wanted: r.k.primary,
        got: r.now.primary,
        by: r.now.resolution?.stage,
      })),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv[2]
    ? [process.argv[2]]
    : Object.keys(SCORED_SETS).filter((s) => kept().rows[`${s}:0`]);
  for (const set of only) {
    const { rows, missed, ...sum } = await evaluate(set);
    console.log(set, JSON.stringify(sum));
    if (process.argv[3]) for (const m of missed) console.log('  ', JSON.stringify(m));
  }
}
