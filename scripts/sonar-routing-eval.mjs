/**
 * Routing results by set, by rules alone (Phase IV-B). No model, no network.
 *
 *   npm run eval:sonar-routing
 *
 * These are later results, not the first runs. Quote the first runs, which are in
 * docs/sonar/evaluation/routing-2026-12-27.json. scripts/sonar-meaning-eval.mjs adds the second
 * stage, from scores measured once with the production embedder.
 */
import { DEVELOPMENT } from '../src/lib/sonar/engine/eval/routing/development.js';
import { VALIDATION_SET } from '../src/lib/sonar/engine/eval/routing/validation.js';
import { HELDOUT_1 } from '../src/lib/sonar/engine/eval/routing/heldout-1.js';
import { HELDOUT_2 } from '../src/lib/sonar/engine/eval/routing/heldout-2.js';
import { runSet } from '../src/lib/sonar/engine/eval/routing/run.js';

const sets = {
  development: DEVELOPMENT,
  validation: VALIDATION_SET,
  'heldout-1': HELDOUT_1,
  'heldout-2': HELDOUT_2,
};
for (const [id, cases] of Object.entries(sets)) {
  const { summary } = runSet(cases);
  const m = summary.methodology;
  console.log(`${id}: method ${m.ok}/${m.n}, company or portfolio ${summary.entity.ok}/${m.n}`);
}
