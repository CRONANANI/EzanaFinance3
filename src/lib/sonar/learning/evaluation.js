/**
 * What a proposed change has to pass before a person may approve it (Phase VIII, Dec 29 2026).
 *
 * The checks follow from its impact (domains.js). Each is run by code against answers written beforehand. Where a
 * check needs written answers from a model it costs money, so without an approved run it stays open and the
 * evaluation is incomplete. That is never counted as a pass. A model's preference is not a check.
 *
 * Three findings fail a change whatever else it does: a material financial error, evidence that does not exist, and
 * data shown to someone who may not see it. Pure.
 */
import { IMPACTS } from './domains.js';

export const EVALUATION_VERSION = 'learning-evaluation-v1';
const C = (label, by, paid = false) => ({ label, by, paid });
export const CHECKS = {
  heldout: C('Questions it was not written from do no worse', 'npm run learning:compile'),
  control: C('Questions it must not touch stay the same', 'npm run learning:compile'),
  no_fact_changed: C('No figure, source or method changes', 'npm run learning:compile'),
  contracts_hold: C(
    'Every component passes its data contract',
    'npm run test:sonar-answer-dashboard',
  ),
  plan_limits: C(
    'The number of sources and rounds stays within its limits',
    'npm run test:sonar-reasoning',
  ),
  entitlements: C('No plan or licence shows more than before', 'npm run test:sonar-stored-access'),
  calculations: C('Figures match ones worked out by hand', 'npm run test:sonar-scenario'),
  provenance: C('Every figure names its source', 'npm run test:sonar-answers'),
  periods: C('Periods and units that differ are not compared', 'npm run test:sonar-methods'),
  denominators: C('Every share says what it is a share of', 'npm run test:sonar-methods'),
  known_dates: C('A past day uses only what was public then', 'npm run test:sonar-cross'),
  written_answers: C(
    'Written answers, read by a person against their evidence',
    'an approved paid run',
    true,
  ),
};
export const SERIOUS = {
  material_error: 'A material financial error',
  invented_evidence: 'Evidence that does not exist',
  data_disclosed: 'Data shown to someone who may not see it',
};

/** @returns {{ version, impact, level, checks: Array<{ id, label, by, paid }> }|null}  null: never learned */
export function contractFor(impact) {
  const i = IMPACTS[impact];
  if (!i || i.level === 'forbidden') return null;
  return {
    version: EVALUATION_VERSION,
    impact,
    level: i.level,
    checks: i.needs.map((id) => ({ id, ...CHECKS[id] })),
  };
}

/**
 * @param {string} impact
 * @param {{ results?: Record<string, 'pass'|'fail'>, serious?: string[], benchmark?: string, waived?: string[] }} e
 *   `waived`: a paid check a reviewer leaves open on purpose. It is recorded as not done, never as passed
 * @returns {{ state: 'evaluation_failed'|'evaluation_incomplete'|'awaiting_approval', failed, open, serious }}
 */
export function judge(impact, e = {}) {
  const c = contractFor(impact);
  if (!c) return { state: 'evaluation_failed', failed: ['never_learned'], open: [], serious: [] };
  const serious = (e.serious || []).filter((s) => SERIOUS[s]);
  const r = e.results || {};
  const failed = c.checks.filter((x) => r[x.id] === 'fail').map((x) => x.id);
  const waived = new Set((e.waived || []).filter((id) => CHECKS[id]?.paid && c.level !== 'high'));
  const open = c.checks.filter((x) => r[x.id] == null && !waived.has(x.id)).map((x) => x.id);
  const state =
    serious.length || failed.length
      ? 'evaluation_failed'
      : open.length || !e.benchmark
        ? 'evaluation_incomplete'
        : 'awaiting_approval';
  return {
    version: EVALUATION_VERSION,
    state,
    failed,
    open,
    notDone: [...waived].filter((id) => r[id] == null),
    serious,
    benchmark: e.benchmark || null,
  };
}
