/**
 * A research plan compared with the question before anything runs (Phase IV-B, Dec 27 2026).
 *
 * It reads the plan and the intent frame and says, part by part, what will be answered and what
 * will not, and why. It never adds a source: a part with no evidence is reported to the reader
 * and to the writer, so the answer cannot pass over it in silence. No confidence number is
 * produced; none here has been calibrated.
 *
 * Pure. Tested in scripts/check-sonar-routing.mjs.
 */
import { SONAR_DATASETS } from '../entitlements.js';
import { supportOf } from '../capabilities/methodology-support.js';
import { OBJECTIVES } from '../semantic/research-intent.js';
import { METHODOLOGY, needsOf } from './methodologies.js';

export const PLAN_CHECK_VERSION = 'plan-check-v1';
const METHOD_OF = { leadership: 'leadership_succession' };
/* A memo's fuller reader stands for the plain one. */
const STANDS_FOR = {
  contracts_profile: 'contracts_history',
  lobbying_profile: 'lobbying_company',
  holder_positioning: 'institutional_13f',
};
const datasetName = (id) => SONAR_DATASETS[id]?.label || null;
const list = (xs) =>
  xs.length < 2 ? xs[0] || '' : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

/**
 * @param {{ tasks, excluded }} plan
 * @param {object} frame  semantic/intent-frame.js
 * @param {{ company?: object|null }} resolution
 * @param {{ composed?: boolean }} opts  a Research Composer result already answers a strategy test
 */
export function checkPlan(plan, frame, resolution = {}, { composed = false } = {}) {
  const ran = new Set();
  for (const t of plan.tasks || []) {
    ran.add(t.source);
    if (STANDS_FOR[t.source]) ran.add(STANDS_FOR[t.source]);
  }
  const why = new Map(
    (plan.excluded || []).flatMap((x) => [
      [x.source, x],
      ...(STANDS_FOR[x.source] ? [[STANDS_FOR[x.source], x]] : []),
    ]),
  );
  const gated = (s) => !ran.has(s) && why.get(s)?.reason === 'not_entitled';
  const parts = [frame.primary, ...frame.secondary].filter(Boolean).map((id) => {
    const m = METHODOLOGY[METHOD_OF[id] || id] || null;
    const support = supportOf(id);
    const needs = m ? needsOf(m, { company: resolution?.company }) : [];
    const has = needs.filter((s) => ran.has(s));
    const locked = [...new Set(needs.filter(gated).map((s) => why.get(s).dataset))];
    const state =
      support?.state === 'unsupported' ||
      (needs.length && !has.length) ||
      (id === 'quant_strategy' && !composed)
        ? 'not_covered'
        : locked.length || has.length < needs.length || support?.state === 'partial'
          ? 'partly_covered'
          : 'covered';
    return {
      objective: id,
      label: OBJECTIVES[id]?.label || id,
      support: support?.state || null,
      state,
      sources: has,
      missing: needs.filter((s) => !ran.has(s)),
      locked,
      limit: support?.gap || null,
    };
  });
  const datasets = frame.datasets.map((s) => ({
    source: s,
    planned: ran.has(s),
    reason: ran.has(s) ? null : why.get(s)?.reason || 'not_available',
  }));
  const locked = [
    ...new Set(
      [
        ...parts.flatMap((p) => p.locked),
        ...frame.datasets.filter(gated).map((s) => why.get(s).dataset),
      ]
        .map(datasetName)
        .filter(Boolean),
    ),
  ];
  const notices = [];
  if (frame.unsupported.length) {
    const near = frame.unsupported.find((l) => l.nearest)?.nearest;
    notices.push(
      `Ezana has no ${list(frame.unsupported.map((l) => l.label))}.${near ? ` This answer uses the nearest evidence: ${near}.` : ' That part is not answered.'}`,
    );
  }
  if (locked.length)
    notices.push(
      `Your plan does not include ${list(locked)}, so that part is answered without ${locked.length > 1 ? 'them' : 'it'}.`,
    );
  if (!composed && parts.some((p) => p.objective === 'quant_strategy'))
    notices.push(supportOf('quant_strategy').gap);
  else if (parts.length > 1) {
    const none = parts.filter((p) => p.state === 'not_covered' && !p.locked.length);
    if (none.length)
      notices.push(
        `No source was available for ${list(none.map((p) => p.label.toLowerCase()))}. That part is not answered from records.`,
      );
  }
  if (frame.ambiguity && !frame.entities.length)
    notices.push(
      'This question does not name a company, fund or portfolio that Sonar could identify, so it is answered in general terms. Name one for specific figures.',
    );
  const covered = parts.filter((p) => p.state !== 'not_covered').length;
  return {
    version: PLAN_CHECK_VERSION,
    status: !plan.tasks?.length
      ? 'no_evidence'
      : parts.length && covered === parts.length && !locked.length && !frame.unsupported.length
        ? 'ready'
        : 'partial',
    parts,
    datasets,
    notices,
  };
}
