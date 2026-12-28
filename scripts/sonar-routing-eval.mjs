/**
 * Routing results by set, and what the second stage would add (Phase IV-B). No generative model.
 *
 *   npm run eval:sonar-routing                 today's results for every set
 *   npm run eval:sonar-routing -- --semantic   also asks the embedder about each question the
 *                                              rules could not read (needs the Supabase service
 *                                              environment; embeddings carry no per-call charge)
 *
 * These are later results, not the first runs. Quote the first runs, which are in
 * docs/sonar/evaluation/routing-2026-12-27.json.
 */
import { DEVELOPMENT } from '../src/lib/sonar/engine/eval/routing/development.js';
import { VALIDATION_SET } from '../src/lib/sonar/engine/eval/routing/validation.js';
import { HELDOUT_1 } from '../src/lib/sonar/engine/eval/routing/heldout-1.js';
import { HELDOUT_2 } from '../src/lib/sonar/engine/eval/routing/heldout-2.js';
import { runSet } from '../src/lib/sonar/engine/eval/routing/run.js';
import { nearestObjective } from '../src/lib/sonar/semantic/nearest-objective.js';

const semantic = process.argv.includes('--semantic');
const embed = semantic
  ? (await import('../src/lib/rag/embed-cached.js')).embedViaSupabaseCached
  : null;
const sets = {
  development: DEVELOPMENT,
  validation: VALIDATION_SET,
  'heldout-1': HELDOUT_1,
  'heldout-2': HELDOUT_2,
};
for (const [id, cases] of Object.entries(sets)) {
  const { rows, summary } = runSet(cases);
  const m = summary.methodology;
  console.log(`${id}: method ${m.ok}/${m.n}, company or portfolio ${summary.entity.ok}/${m.n}`);
  if (!semantic) continue;
  const unread = rows.filter(
    (r) => !r.route.reading.primary && !r.case.primary.includes('general'),
  );
  let right = 0;
  let wrong = 0;
  for (const r of unread) {
    const n = await nearestObjective(r.case.q, { embed, timeoutMs: 8000 });
    if (!n) continue;
    const ok = r.case.primary.includes(n.id);
    if (ok) right += 1;
    else wrong += 1;
    console.log(`  ${ok ? 'right' : 'WRONG'} ${n.id} (${n.similarity}) ${r.case.q}`);
  }
  console.log(`  second stage: ${unread.length} unread, ${right} right, ${wrong} wrong, rest left`);
}
