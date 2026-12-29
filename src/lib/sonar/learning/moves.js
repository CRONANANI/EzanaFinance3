/**
 * One step of an administrator, checked before it reaches the database (Phase VIII, Dec 29 2026).
 *
 * The database holds the same table of steps and refuses again (docs/security/sql/21). Here the step is also
 * compared with what the reviewed files hold: a release can only name a lesson and version that passed its gate.
 * What the evaluation concludes is worked out from its results and never taken from the caller. Pure.
 */
import { touchesForbidden } from './domains.js';
import { CHECKS, SERIOUS, judge } from './evaluation.js';
import { CANDIDATE_MOVES, LIFECYCLE, mayMove } from './lifecycle.js';

const ID = /^[a-z0-9-]{3,120}$/;
const no = (error) => ({ ok: false, error });
const RESULTS = new Set(['pass', 'fail']);

function cleanEvaluation(e) {
  if (!e || typeof e !== 'object') return null;
  const results = {};
  for (const [k, v] of Object.entries(e.results || {}))
    if (CHECKS[k] && RESULTS.has(v)) results[k] = v;
  const ids = (xs, of) => (Array.isArray(xs) ? xs.filter((x) => of[x]) : []);
  return {
    results,
    serious: ids(e.serious, SERIOUS),
    waived: ids(e.waived, CHECKS),
    benchmark: /^[\w@.:-]{3,80}$/.test(String(e.benchmark || '')) ? String(e.benchmark) : null,
  };
}

/** Where the reviewed files have a lesson: { state, current } or null when no file has this version. */
export function inFiles(snapshot, id, version) {
  const has = (l) => l.id === id && l.version === version;
  const own = (snapshot.lessons || []).find((l) => l.id === id);
  const state = (snapshot.lessons || []).some(has)
    ? 'active'
    : (snapshot.staged || []).some(has)
      ? 'staged'
      : (snapshot.previous || []).some(has)
        ? 'superseded'
        : null;
  const old = (snapshot.previous || []).find(has);
  return (
    state && {
      state,
      current: own?.version ?? null,
      ...(state === 'superseded' && old?.fits === false ? { gone: old.lacks || [] } : {}),
    }
  );
}

/**
 * @param {object} body  { kind, id, version?, to, reason, evaluation? }. `to: 'evaluated'` records an evaluation
 * @param {{ candidate?: object|null, release?: object|null, snapshot }} now
 * @returns {{ ok: true, args } | { ok: false, error }}
 */
export function cleanMove(body, { candidate = null, release = null, snapshot } = {}) {
  const { kind, id } = body || {};
  if (!['candidate', 'release'].includes(kind) || !ID.test(String(id || '')))
    return no('Name a candidate or a lesson.');
  const reason = String(body.reason || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
  if (reason.length < 10) return no('Give a reason of at least ten characters.');
  if (/[\w.+-]+@[\w-]+\.\w+/.test(reason)) return no('Leave personal details out of the reason.');
  let to = String(body.to || '');
  if (kind === 'release') {
    const version = Number(body.version);
    const file = Number.isInteger(version) ? inFiles(snapshot, id, version) : null;
    if (!file) return no('No reviewed file has this lesson and version.');
    if (file.gone && ['active', 'staged'].includes(to))
      return no(
        `This version cannot be put back: it needs ${file.gone.join(', ') || 'an approval'}, which it no longer has.`,
      );
    if (!mayMove('release', release?.state || file.state, to))
      return no('That step is not possible from here.');
    return {
      ok: true,
      args: {
        p_kind: kind,
        p_id: id,
        p_version: version,
        p_to: to,
        p_reason: reason,
        p_file: file,
      },
    };
  }
  if (!candidate) return no('This candidate does not exist.');
  let evaluation = null;
  if (candidate.state === 'awaiting_evaluation' && to === 'evaluated') {
    const e = cleanEvaluation(body.evaluation);
    if (!e || !Object.keys(e.results).length) return no('Give the result of at least one check.');
    evaluation = { ...judge(candidate.impact, e), results: e.results };
    to = evaluation.state;
  } else if (['evaluation_failed', 'evaluation_incomplete', 'awaiting_approval'].includes(to))
    return no('The results of the checks decide this.');
  if (!mayMove('candidate', candidate.state, to)) return no('That step is not possible from here.');
  if (to !== 'rejected' && touchesForbidden(candidate.proposed_change))
    return no('Access, plans, licences and spending are never learned.');
  return {
    ok: true,
    args: {
      p_kind: kind,
      p_id: id,
      p_version: null,
      p_to: to,
      p_reason: reason,
      p_evaluation: evaluation,
    },
  };
}

/** The steps a person can choose for a candidate, with an evaluation as one step. */
export const stepsOf = (state) =>
  state === 'awaiting_evaluation'
    ? ['evaluated', 'rejected']
    : (CANDIDATE_MOVES[state] || []).filter((s) => s !== 'superseded');
export const stepLabel = (s) => (s === 'evaluated' ? 'Record evaluation' : LIFECYCLE[s]);
