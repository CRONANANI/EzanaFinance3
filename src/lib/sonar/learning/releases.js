/**
 * Which reviewed lessons may run now (Phase VIII, Dec 29 2026). SERVER state, read-only here.
 *
 * The compiled snapshot holds every lesson that passed its gate and was approved. A release can only narrow it:
 * hold a lesson for testers, suspend it, retire it, or put an earlier approved version back in its place. A release
 * for something the snapshot does not hold does nothing, so the database can never add a lesson that was not
 * reviewed.
 *
 *   no release      the lesson runs as it was approved, in the file
 *   staged          testers only
 *   suspended, retired, superseded   nobody
 *   active          everyone, with the version the release names
 *
 * When the releases cannot be read, the last known ones stay in force. When none was ever read, no lesson runs:
 * that is Sonar without its learning layer, which is a known state, and a suspended lesson never comes back
 * because a table did not answer.
 */
import { SNAPSHOT } from './snapshot.generated.js';

export const RELEASES_VERSION = 'lesson-releases-v1';
const KEEP_MS = 60_000;
const OFF = new Set(['suspended', 'retired', 'superseded']);
const EMPTY = { version: 'none', lessons: [] };
/* rows: null until something is known. `compiled`: there is no release table, so the file alone decides. */
let state = { rows: null, compiled: true, at: 0 };

/** The lessons in force for a reader. Pure. */
export function inForce(snapshot, rows, { tester = false } = {}) {
  if (!rows?.length) return snapshot;
  const by = new Map();
  for (const r of rows) by.set(r.lesson_id, [...(by.get(r.lesson_id) || []), r]);
  const earlier = snapshot.previous || [];
  const waiting = snapshot.staged || [];
  const lessons = [];
  const ids = new Set([...snapshot.lessons, ...waiting].map((l) => l.id));
  for (const id of [...ids].sort()) {
    const own = snapshot.lessons.find((l) => l.id === id) || null;
    const all = [own, ...waiting, ...earlier].filter((l) => l?.id === id);
    const rel = by.get(id) || [];
    const pick = (states) =>
      all.find((l) => rel.some((r) => r.version === l.version && states.includes(r.state)));
    const staged = tester ? pick(['staged']) : null;
    const active = pick(['active']);
    const row = own && rel.find((r) => r.version === own.version);
    const kept = own && (!row || !(OFF.has(row.state) || row.state === 'staged')) ? own : null;
    const l = staged || active || kept;
    if (l) lessons.push(l);
  }
  const tag =
    lessons.map((l) => `${l.id}@${l.version}`).join() !==
    snapshot.lessons.map((l) => `${l.id}@${l.version}`).join();
  /* A run records which set it had, so a change of releases is visible in what it stored. */
  return {
    ...snapshot,
    lessons,
    version: tag ? `${snapshot.version}+${lessons.length}` : snapshot.version,
  };
}

/** The set for this reader, from what was last read. */
export function currentSnapshot({ tester = false } = {}) {
  if (state.compiled) return SNAPSHOT;
  return state.rows ? inForce(SNAPSHOT, state.rows, { tester }) : EMPTY;
}

const ABSENT = new Set(['42P01', 'PGRST205']);
/** Reads the releases, at most once a minute and never for longer than `ms`. Never throws. */
export async function refreshReleases(admin, { ms = 800, now = Date.now() } = {}) {
  if (!admin || now - state.at < KEEP_MS) return;
  let t;
  const r = await Promise.race([
    Promise.resolve(
      admin.from('sonar_learning_releases').select('lesson_id, version, state').limit(500),
    ).catch((error) => ({ error })),
    new Promise((ok) => {
      t = setTimeout(() => ok({ error: { code: 'timeout' } }), ms);
    }),
  ]);
  clearTimeout(t);
  if (!r?.error && Array.isArray(r?.data)) state = { rows: r.data, compiled: false, at: now };
  else if (ABSENT.has(r?.error?.code) && !state.rows)
    state = { rows: null, compiled: true, at: now };
  /* Not answered: what is known stays. If nothing is, no lesson runs until it can be read. */
  else state = { ...state, compiled: false, at: now - KEEP_MS + 5_000 };
}
/** For tests. */
export const resetReleases = (x = { rows: null, compiled: true, at: 0 }) => {
  state = x;
};
