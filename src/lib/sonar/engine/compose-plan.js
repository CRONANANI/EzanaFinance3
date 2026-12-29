/**
 * Several capabilities combined into one source list (Dec 28 2026).
 *
 * "Is the market underestimating the risks of Microsoft's AI spending?" needs capital investment,
 * profitability, expectations and risk. Each capability says what it reads; this puts them
 * together, reads a source once whoever asked for it, and gives each a turn before any gets a
 * second, so a limit on the number of sources never silences one part of the question.
 *
 * It also records the part each source plays:
 *   direct    evidence for what is asked
 *   context   helps to read it
 *   leading   can move first and proves nothing alone
 *
 * It adds to the method's own choice (methodologies.js) and never removes from it. Pure.
 */
import { RESEARCH_CAPABILITY } from '../capabilities/research-capabilities.js';

export const COMPOSE_VERSION = 'compose-plan-v1';
const MAX_CAPABILITIES = 5;
/* A company's fuller contract reader covers the plain list. */
const SAME = { contracts_history: 'contracts_profile' };

/**
 * @param {string[]} ids  capabilities the question needs, the first leading
 * @param {{ depth?: string, market?: boolean }} opts  `market`: the question names no company
 */
export function composeCapabilities(ids = [], { depth = 'standard', market = false } = {}) {
  const asked = [...new Set(ids)].filter((id) => RESEARCH_CAPABILITY[id]);
  const usable = (id) => {
    const c = RESEARCH_CAPABILITY[id];
    /* Without a company, only a capability that reads the market as a whole has a subject. */
    const about = !market || c.entities.includes('market') || c.entities.includes('economy');
    return c.available && !c.portfolio && about && (!c.depth || c.depth === depth);
  };
  /* What the first two need to be read properly, one step and no further. */
  const built = asked
    .slice(0, 2)
    .flatMap((id) => RESEARCH_CAPABILITY[id].builds)
    .filter((id) => !asked.includes(id));
  const all = [...new Set([...asked, ...built])].slice(0, MAX_CAPABILITIES);
  const run = all.filter(usable).map((id) => RESEARCH_CAPABILITY[id]);
  const roles = new Map();
  const order = [];
  const put = (source, role, by) => {
    const had = roles.get(source);
    if (had) {
      if (!had.by.includes(by)) had.by.push(by);
      return;
    }
    roles.set(source, { source, role, by: [by] });
    order.push(source);
  };
  for (const role of ['required', 'context', 'leading']) {
    const name = role === 'required' ? 'direct' : role;
    const width = Math.max(0, ...run.map((c) => c[role].length));
    for (let i = 0; i < width; i += 1)
      for (const c of run) if (c[role][i]) put(c[role][i], name, c.id);
  }
  return {
    version: COMPOSE_VERSION,
    capabilities: run.map((c) => c.id),
    supporting: built.filter((id) => all.includes(id) && usable(id)),
    unavailable: asked
      .filter((id) => !usable(id))
      .map((id) => ({
        id,
        label: RESEARCH_CAPABILITY[id].label,
        gap: RESEARCH_CAPABILITY[id].gap,
      })),
    limits: run.filter((c) => c.gap).map((c) => ({ id: c.id, label: c.label, gap: c.gap })),
    calculations: [...new Set(run.flatMap((c) => c.calculates))],
    views: [...new Set(run.flatMap((c) => c.views))],
    sources: order.map((s) => roles.get(s)),
    replaces: Object.fromEntries(Object.entries(SAME).filter(([, by]) => roles.has(by))),
  };
}

/** How each planned source is to be used, for the writer and the stored plan. */
export function evidenceRoles(composed, tasks, excluded = [], standsFor = {}) {
  if (!composed) return [];
  const ran = new Set(tasks.map((t) => t.source));
  const why = new Map(excluded.map((x) => [x.source, x.reason]));
  /* A memo's fuller reader stands for the plain one. */
  const read = (s) => ran.has(s) || ran.has(standsFor[s]);
  return composed.sources.map((s) => ({
    ...s,
    role: read(s.source) ? s.role : 'unavailable',
    ...(read(s.source) ? {} : { wanted: s.role, reason: why.get(s.source) || 'not_available' }),
  }));
}
