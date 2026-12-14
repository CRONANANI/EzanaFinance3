/**
 * SCLE: how retrieved lessons reach a research run (Dec 2026).
 *
 * Three bounded effects, and nothing else:
 *   1. a research checklist and guards, as a short block in the research or synthesis prompt
 *      (method only: what to look for and what never to do, never facts to repeat);
 *   2. small lifts to engine v3 domain scores (at most +0.15 each, +0.2 in total; at most two
 *      added domains, below the strongest routed domain), so the planner considers the
 *      sources a lesson names; the planner's own threshold, entitlements and needs still
 *      decide;
 *   3. chart hints recorded on the plan, each naming the data it requires. A hint never
 *      draws a chart: a chart needs retrieved or computed rows (principle U6).
 *
 * The whole layer is switched off with SONAR_LEARNING=off, which returns the plan exactly as
 * it was before the engine existed.
 */
import { BOUNDS } from './constants.js';
import { UNIVERSAL_PRINCIPLES } from './principles.js';
import { retrieveLessons } from './retrieve.js';
import { SNAPSHOT } from './snapshot.generated.js';

export function learningEnabled(env = process.env) {
  return String(env?.SONAR_LEARNING || '').toLowerCase() !== 'off';
}

function uniq(list) {
  return [...new Set(list.filter(Boolean))];
}

/** The compact, explainable record of what learning contributed. */
export function summarise(hits, snapshot = SNAPSHOT) {
  const checklist = uniq(hits.flatMap((h) => h.lesson.directives?.checklist || [])).slice(
    0,
    BOUNDS.maxChecklistItems,
  );
  const guards = uniq(hits.flatMap((h) => h.lesson.directives?.guards || [])).slice(
    0,
    BOUNDS.maxGuards,
  );
  const evidenceHints = uniq(hits.flatMap((h) => h.lesson.directives?.evidenceHints || []));
  const chartHints = [];
  const seen = new Set();
  for (const h of hits)
    for (const c of h.lesson.directives?.chartHints || [])
      if (!seen.has(c.family)) {
        seen.add(c.family);
        chartHints.push({ family: c.family, requires: c.requires, when: c.when || null });
      }
  return {
    snapshotVersion: snapshot.version,
    lessons: hits.map((h) => ({
      id: h.lesson.id,
      version: h.lesson.version,
      layer: h.lesson.layer,
      title: h.lesson.title,
      score: h.score,
      reasons: h.reasons,
    })),
    checklist,
    guards,
    evidenceHints,
    chartHints,
  };
}

/** The prompt block. Bounded in length; empty when nothing applies. */
export function contextFrom(summary) {
  if (!summary?.lessons?.length) return '';
  const lines = [
    `Reviewed research method (Sonar learning snapshot ${summary.snapshotVersion}). Apply it as method; it holds no facts about this question.`,
  ];
  /* Guards first: if the block has to be cut, the checklist's tail goes, never a rule. */
  const never = uniq([
    ...summary.guards,
    ...UNIVERSAL_PRINCIPLES.filter((p) =>
      ['U1-no-fabrication', 'U3-research-before-asking'].includes(p.id),
    ).map((p) => p.text),
  ]);
  lines.push('Always:');
  for (const g of never) lines.push(`- ${g}`);
  if (summary.checklist.length) {
    lines.push('Research checklist:');
    for (const c of summary.checklist) lines.push(`- ${c}`);
  }
  let out = '';
  for (const l of lines) {
    if (out.length + l.length + 1 > BOUNDS.maxContextChars) break;
    out += (out ? '\n' : '') + l;
  }
  return out;
}

/** The adaptive router's hook (router.js). */
export function learningForPlan(plan, text, opts = {}) {
  if (!learningEnabled(opts.env)) return null;
  const hits = retrieveLessons(
    {
      scenario: plan.primaryScenario,
      supporting: plan.supportingScenarios || [],
      domains: [],
      /* router.js sets plan.industry from industryIntent (industry-supply.js) on C10. */
      industry: plan.industry?.industry || null,
      text: String(text || plan.resolvedQuestion || ''),
    },
    opts,
  );
  if (!hits.length) return null;
  const summary = summarise(hits, opts.snapshot);
  return { ...summary, context: contextFrom(summary) };
}

/** Engine v3's hook: lessons for a research spec (engine.js). */
export function learningForSpec(spec, { industry = null, ...opts } = {}) {
  if (!learningEnabled(opts.env)) return null;
  const domains = (spec.domains || []).filter((d) => d.score >= 0.3).map((d) => d.id);
  const hits = retrieveLessons(
    {
      scenario: null,
      supporting: [],
      domains,
      industry,
      text: String(spec.rawQuery || spec.question || ''),
    },
    opts,
  );
  if (!hits.length) return null;
  const summary = summarise(hits, opts.snapshot);
  return {
    ...summary,
    context: contextFrom(summary),
    domainHints: mergeHints(hits),
  };
}

function mergeHints(hits) {
  const out = {};
  for (const h of hits)
    for (const [d, w] of Object.entries(h.lesson.directives?.domainHints || {}))
      out[d] = Math.min(
        BOUNDS.maxDomainBoostTotal,
        (out[d] || 0) + Math.min(w, BOUNDS.maxDomainBoost),
      );
  return out;
}

/**
 * Applies domain hints to a spec's domain list and returns a new list plus the audit of
 * each change. `known` is the set of domain ids the engine has; an unknown id is ignored.
 */
export function boostDomains(domains, hints, known) {
  const list = (domains || []).map((d) => ({ ...d }));
  const changes = [];
  const top = list.reduce((m, d) => Math.max(m, d.score || 0), 0);
  let added = 0;
  for (const [id, w] of Object.entries(hints || {}).sort()) {
    if (known && !known.has(id)) continue;
    const boost = Math.min(w, BOUNDS.maxDomainBoostTotal);
    const d = list.find((x) => x.id === id);
    if (d) {
      const before = d.score;
      d.score = Number(Math.min(1, before + boost).toFixed(3));
      d.why = [...(d.why || []), 'learning'];
      changes.push({ domain: id, from: before, to: d.score });
    } else if (added < BOUNDS.maxAddedDomains) {
      /* An added domain never outranks what the question itself routed to. */
      const score = Number(Math.min(BOUNDS.maxAddedDomainScore, boost * 3, top || 1).toFixed(3));
      list.push({ id, score, why: ['learning'] });
      changes.push({ domain: id, from: 0, to: score });
      added += 1;
    }
  }
  list.sort((a, b) => b.score - a.score);
  return { domains: list, changes };
}

/** Domain lifts change which sources a run calls, so they stay off until a live benchmark of
 *  the candidate has passed; set SONAR_LEARNING_BOOSTS=on to enable. */
export function learningBoostsEnabled(env = process.env) {
  return learningEnabled(env) && String(env?.SONAR_LEARNING_BOOSTS || '').toLowerCase() === 'on';
}
