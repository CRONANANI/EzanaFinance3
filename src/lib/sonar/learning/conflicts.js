/**
 * Whether the reviewed lessons can run together (Phase VIII-B, Dec 29 2026).
 *
 * Each lesson passes its own gate. Two that pass can still say opposite things about one question, say the same thing
 * twice, or together push the last instruction out of a block that has a limit. Two kinds are found here: a conflict
 * stops the compile, and a note is shown to the reviewer. fitsNow() says whether an older version still names things
 * that exist, so putting it back cannot bring back a method the app no longer has. Pure.
 */
import { BOUNDS, ENTITY_FRESHNESS_DAYS } from './constants.js';

export const CONFLICTS_VERSION = 'lesson-conflicts-v1';
const STOP = new Set(
  'the and for that this with from when what which each only every into than then have has not never does without'.split(
    ' ',
  ),
);
const words = (s) =>
  new Set(
    (
      String(s || '')
        .toLowerCase()
        .match(/[a-z]{3,}/g) || []
    ).filter((w) => !STOP.has(w)),
  );
const alike = (a, b) => {
  const [x, y] = [words(a), words(b)];
  const both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(1, x.size + y.size - both);
};
const forbids = (s) => /\b(?:do not|don['’]t|never|avoid|must not|leave out)\b/i.test(s);
const meet = (a, b) => (a || []).some((x) => (b || []).includes(x));
/** Lessons one question can reach at once. */
const meets = (a, b) =>
  meet(a.applies?.scenarios, b.applies?.scenarios) || meet(a.applies?.domains, b.applies?.domains);
const said = (l) => [
  ...(l.directives?.checklist || []).map((text) => ({ text, kind: 'checklist' })),
  ...(l.directives?.guards || []).map((text) => ({ text, kind: 'guard' })),
];

/**
 * @param {object[]} lessons  the whole set that would run together
 * @returns {Array<{ kind, level: 'conflict'|'note', a, b, why }>}
 */
export function conflictsOf(lessons) {
  const out = [];
  const add = (kind, level, a, b, why) => out.push({ kind, level, a: a.id, b: b?.id || null, why });
  lessons.forEach((a, i) => {
    for (const b of lessons.slice(i + 1)) {
      if (!meets(a, b)) continue;
      for (const x of said(a))
        for (const y of said(b)) {
          const share = alike(x.text, y.text);
          if (share >= 0.6 && forbids(x.text) !== forbids(y.text))
            add('contradiction', 'conflict', a, b, 'One asks for what the other forbids.');
          else if (share >= 0.7) add('duplicate', 'note', a, b, 'They give the same instruction.');
        }
      /* The same picture drawn from two different kinds of data. */
      for (const x of a.directives?.chartHints || [])
        for (const y of b.directives?.chartHints || [])
          if (x.family === y.family && x.requires !== y.requires)
            add('presentation', 'conflict', a, b, `Both ask for ${x.family} from different data.`);
      const [m, n] = [a.directives?.methods || {}, b.directives?.methods || {}];
      for (const k of Object.keys(m))
        if (n[k] && n[k] !== m[k])
          add('method_version', 'conflict', a, b, `They rest on two versions of ${k}.`);
      const lift = Object.keys(a.directives?.domainHints || {}).filter(
        (d) =>
          (a.directives.domainHints[d] || 0) + (b.directives?.domainHints?.[d] || 0) >
          BOUNDS.maxDomainBoostTotal,
      );
      if (lift.length)
        add('acquisition', 'note', a, b, `Together they lift ${lift.join(', ')} to its limit.`);
    }
  });
  /* What one route could load at once, against what a block can hold. */
  const routes = new Set(lessons.flatMap((l) => l.applies?.scenarios || []));
  for (const r of routes) {
    const on = lessons.filter((l) => l.applies?.scenarios?.includes(r));
    const n = new Set(on.flatMap((l) => l.directives?.checklist || [])).size;
    if (on.length > 1 && n > BOUNDS.maxChecklistItems)
      out.push({
        kind: 'crowded',
        level: 'note',
        a: on.map((l) => l.id).join(', '),
        b: null,
        why: `On route ${r} they hold ${n} checklist lines and ${BOUNDS.maxChecklistItems} fit.`,
      });
  }
  return out.filter(
    (x, i, all) =>
      all.findIndex((y) => y.kind === x.kind && y.a === x.a && y.b === x.b && y.why === x.why) ===
      i,
  );
}

/**
 * Whether a lesson still fits the app it would run in.
 * @param {{ scenarios: Set<string>, domains: Set<string>, now?: Date }} app  what exists now
 * @returns {string[]} what is missing. Empty: it fits
 */
export function fitsNow(lesson, { scenarios, domains, now = null }) {
  const out = [];
  for (const s of lesson.applies?.scenarios || []) if (!scenarios.has(s)) out.push(`route ${s}`);
  for (const d of [
    ...(lesson.applies?.domains || []),
    ...Object.keys(lesson.directives?.domainHints || {}),
  ])
    if (!domains.has(d)) out.push(`domain ${d}`);
  if (
    now &&
    lesson.layer === 'entity' &&
    now - Date.parse(lesson.provenance?.observedAt) > ENTITY_FRESHNESS_DAYS * 864e5
  )
    out.push('facts that are still recent');
  return [...new Set(out)];
}
