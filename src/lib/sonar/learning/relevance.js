/**
 * SCLE: dataset relevance learning, outage-aware (Dec 2026).
 *
 * engine/recalibrate.js scores each domain x source by how often its evidence is cited. Two
 * things bend that score in production:
 *   - outages: a source that timed out was never given a chance to be cited. Counting that
 *     run against it teaches the engine to stop asking a source that is merely slow (the
 *     audit found task:lobbying_company failing 19 of 22 runs on timeouts);
 *   - popularity: a source the planner already favours is selected more, so raw selection or
 *     raw citation counts reward incumbency. Utility here is citations per successful
 *     retrieval, and a source with too few successful runs keeps its current weight.
 *
 * This module only computes the evidence; proposeConfig and the benchmark gate in
 * recalibrate.js still decide, and promotion stays manual.
 */
import { sourceUtility } from '@/lib/sonar/engine/recalibrate';

export const RELEVANCE_VERSION = 'scle-relevance-v1';
export const MIN_SUCCESSFUL_RUNS = 5;

/**
 * @param {Array} runs     sonar_research_runs rows (id, primary_domain, plan, evidence_decisions, report)
 * @param {Array} feedback accepted sonar_research_feedback rows
 * @param {Array} events   sonar_research_events rows with leg 'task:<source>' (run_id, leg, ok, note)
 */
export function outageAwareUtility(runs, feedback = [], events = []) {
  const failed = new Map(); /* run_id -> Set(source) */
  for (const e of events) {
    if (e.ok !== false || !String(e.leg || '').startsWith('task:')) continue;
    const src = e.leg.slice(5);
    if (!failed.has(e.run_id)) failed.set(e.run_id, new Set());
    failed.get(e.run_id).add(src);
  }
  /* Drop each failed task from its run before scoring, so an outage is neither a miss nor
     a success. */
  const cleaned = runs.map((r) => {
    const bad = failed.get(r.id);
    if (!bad) return r;
    return {
      ...r,
      plan: { ...(r.plan || {}), tasks: (r.plan?.tasks || []).filter((t) => !bad.has(t.source)) },
    };
  });
  const outages = new Map();
  for (const r of runs)
    for (const s of failed.get(r.id) || []) {
      const k = `${r.primary_domain}|${s}`;
      outages.set(k, (outages.get(k) || 0) + 1);
    }
  return sourceUtility(cleaned, feedback).map((u) => {
    const out = outages.get(`${u.domain}|${u.source}`) || 0;
    return {
      ...u,
      outages: out,
      citedPerSelected: u.selected ? u.cited / u.selected : 0,
      /* Too little clean data: the weight stays where it is. */
      eligible: u.runs >= MIN_SUCCESSFUL_RUNS,
    };
  });
}
