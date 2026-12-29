/**
 * Every routing question by set, what each set is for, and questions that are nearly the same (Phase VIII).
 *
 *   development   read while the rules were written
 *   calibration   scored by the embedder to set what a similarity means (semantic/calibration.js)
 *   regression    was locked, then influenced a change. It guards against a step back and proves nothing new
 *   locked        never read while writing. Its first run is the only one quoted
 *
 * A question in a locked set that is close to one from development or calibration measures memory, so it is listed
 * and left out of the figure. Pure.
 */
import { COMPOSED } from './composed.js';
import { DEVELOPMENT } from './development.js';
import { HELDOUT_1 } from './heldout-1.js';
import { HELDOUT_2 } from './heldout-2.js';
import { HELDOUT_3 } from './heldout-3.js';
import { HELDOUT_4 } from './heldout-4.js';
import { HELDOUT_5 } from './heldout-5.js';
import { HELDOUT_6 } from './heldout-6.js';
import { HELDOUT_7 } from './heldout-7.js';
import { INVESTOR_LANGUAGE } from './investor-language.js';
import { VALIDATION_SET } from './validation.js';
import { universeAsk } from '../../../universe/ask.js';
import { runSet } from './run.js';

export const SETS_VERSION = 'routing-sets-v2';
const S = (id, use, cases) => ({ id, use, cases });
export const SETS = [
  S('development', 'development', DEVELOPMENT),
  S('validation', 'development', VALIDATION_SET),
  S('investor-language', 'calibration', INVESTOR_LANGUAGE),
  S('composed', 'development', COMPOSED),
  S('heldout-1', 'calibration', HELDOUT_1),
  S('heldout-2', 'calibration', HELDOUT_2),
  S('heldout-3', 'calibration', HELDOUT_3),
  S('heldout-4', 'calibration', HELDOUT_4),
  S('heldout-5', 'locked', HELDOUT_5),
  /* Their misses were read before the reading was changed, so both are regression material from Phase VIII-B on. */
  S('heldout-6', 'regression', HELDOUT_6),
  S('heldout-7', 'regression', HELDOUT_7),
];
const STOP = new Set(
  'a an the of in on for to is are was were do does did it its my i and or with at by from that this what how which who why'.split(
    ' ',
  ),
);
const words = (q) =>
  new Set(
    (
      String(q)
        .toLowerCase()
        .match(/[a-z0-9]+/g) || []
    ).filter((w) => !STOP.has(w)),
  );
/** Pairs across sets whose words are at least this share the same. */
export function nearDuplicates(least = 0.75, sets = SETS) {
  const all = sets.flatMap((s) => s.cases.map((k) => ({ set: s.id, q: k.q, w: words(k.q) })));
  const out = [];
  for (let i = 0; i < all.length; i += 1)
    for (let j = i + 1; j < all.length; j += 1) {
      const [a, b] = [all[i], all[j]];
      if (a.set === b.set || a.w.size < 3 || b.w.size < 3) continue;
      const both = [...a.w].filter((x) => b.w.has(x)).length;
      const share = both / (a.w.size + b.w.size - both);
      if (share >= least)
        out.push({ a: a.set, b: b.set, q: a.q, like: b.q, share: Number(share.toFixed(2)) });
    }
  return out;
}

const tally = (rows, f) => {
  const v = rows.map(f).filter((x) => x != null);
  return { ok: v.filter(Boolean).length, n: v.length };
};
/** A set measured on ten things that are not one score. */
export function measureSet(cases) {
  const { rows, summary } = runSet(cases);
  const grouped = (k) =>
    k.group ? universeAsk(k.q, { companies: [] })?.universe.kind === k.group : null;
  const kinds = {};
  for (const r of rows) {
    const x = (kinds[r.case.kind || r.case.cat] ||= { ok: 0, n: 0 });
    x.n += 1;
    if (r.grade.primary) x.ok += 1;
  }
  return {
    questions: rows.length,
    primaryObjective: tally(rows, (r) => r.grade.primary),
    secondaryObjectives: tally(rows, (r) => r.grade.secondary),
    entity: tally(rows, (r) => r.grade.entity),
    group: tally(rows, (r) => grouped(r.case)),
    capability: tally(rows, (r) => r.grade.method),
    unnecessaryClarification: tally(rows, (r) => r.grade.needlessAsk),
    unsupportedRecognised: tally(rows, (r) => r.grade.limit),
    wrongObjective: tally(rows, (r) => !r.grade.primary && Boolean(r.route.reading.primary)),
    /* A wrong objective given as settled. An open or tentative reading is said to be one, so it counts only as
       wrong. Before Phase VIII-B this figure was what `wrongObjective` is now. */
    confidentAndWrong: tally(
      rows,
      (r) =>
        !r.grade.primary && Boolean(r.route.reading.primary) && r.route.reading.status === 'clear',
    ),
    askedWhenItShould: tally(rows, (r) => r.grade.asked),
    conversation: tally(rows, (r) => (r.case.after ? r.grade.entity && r.grade.primary : null)),
    byKind: kinds,
    latencyMs: summary.latencyMs,
    missed: rows
      .filter((r) => !r.grade.primary)
      .map((r) => ({ q: r.case.q, wanted: r.case.primary, got: r.route.reading.primary || null })),
  };
}
