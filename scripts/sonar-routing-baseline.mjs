/**
 * Every routing set, measured in each mode on its own, with the versions it was measured with.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/sonar-routing-baseline.mjs [out.json]
 *
 * `rules` is the deterministic reading alone. `meaning` adds the embedder's stored scores, and only for sets that were
 * scored. The two are never averaged together. No network, no model.
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { SETS, SETS_VERSION, measureSet } from '../src/lib/sonar/engine/eval/routing/sets.js';
import {
  MATCH_VERSION,
  MATCHABLE,
  descriptionsKey,
} from '../src/lib/sonar/semantic/capability-match.js';
import { CALIBRATION } from '../src/lib/sonar/semantic/calibration.js';
import { RESEARCH_INTENT_VERSION } from '../src/lib/sonar/semantic/research-intent.js';
import { RESOLVE_VERSION } from '../src/lib/sonar/semantic/resolve-intent.js';
import { UNCERTAINTY_VERSION } from '../src/lib/sonar/semantic/uncertainty.js';
import { evaluate } from './sonar-meaning-eval.mjs';

const SCORED = {
  development: 'dev',
  validation: 'val',
  'investor-language': 'il',
  composed: 'mix',
  'heldout-1': 'h1',
  'heldout-2': 'h2',
  'heldout-3': 'h3',
  'heldout-4': 'h4',
  'heldout-5': 'h5',
};
export async function baseline() {
  const sets = [];
  for (const s of SETS) {
    const { latencyMs: _, missed, byKind: __, ...rules } = measureSet(s.cases);
    let meaning = null;
    if (SCORED[s.id]) {
      const m = await evaluate(SCORED[s.id]);
      meaning = { ok: m.withMeaning, n: m.n, lost: m.lost.length };
    }
    sets.push({
      id: s.id,
      use: s.use,
      sha: createHash('sha256').update(JSON.stringify(s.cases)).digest('hex').slice(0, 16),
      rules: { ...rules, missed: missed.length },
      meaning,
    });
  }
  return {
    measured: '2026-12-29',
    versions: {
      sets: SETS_VERSION,
      reading: RESEARCH_INTENT_VERSION,
      resolve: RESOLVE_VERSION,
      uncertainty: UNCERTAINTY_VERSION,
      match: MATCH_VERSION,
      embedder: 'gte-small, 384 dimensions, on Supabase',
      descriptions: descriptionsKey(),
      described: MATCHABLE.length,
      accept: CALIBRATION.accept,
      acceptAgainst: CALIBRATION.acceptAgainst,
      alsoLift: CALIBRATION.alsoLift,
    },
    sets,
  };
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(await baseline(), null, 2));
