/**
 * How far each part of a question was answered (Phase V, Dec 28 2026).
 *
 * One record for each objective: which capability serves it, whether its sources answered, what
 * was calculated, what limits it and whether more research could change that. The state is one of
 * six words and never a percentage: nothing here has been measured against outcomes, so a number
 * would claim a precision that does not exist.
 *
 * Pure. Tested in scripts/check-sonar-reasoning.mjs.
 */
export const COMPLETENESS_VERSION = 'completeness-v1';
export const COMPLETENESS_STATES = {
  complete: 'Complete within the available evidence',
  partial: 'Answered in part',
  unsupported: 'Not something Ezana has data for',
  unavailable_provider: 'The source did not answer',
  restricted_dataset: 'Not in your plan',
  unresolved: 'Not settled',
};
const list = (x) => (Array.isArray(x) ? x : []);

/**
 * @param {{ parts, outcomes, relations, hypotheses, capabilities, depth, gaps }} q
 *   parts      engine/plan-check.js check.parts, after the last round
 *   outcomes   Map source -> 'read' | 'empty' | 'failed' | 'skipped'
 *   capabilities  capability entries behind the question (objective, depth, gap)
 */
export function completenessOf({
  parts = [],
  outcomes = new Map(),
  relations = [],
  hypotheses = [],
  capabilities = [],
  depth = 'standard',
} = {}) {
  return parts.map((p) => {
    const own = capabilities.filter((c) => c.objective === p.objective);
    const at = (state) => p.sources.filter((s) => (outcomes.get(s) || 'skipped') === state);
    const read = at('read');
    const failed = [...at('failed'), ...at('skipped')];
    const empty = at('empty');
    const mine = relations.filter((r) => own.some((c) => r.capabilities.includes(c.id)));
    const done = mine.filter((r) => r.status === 'measured');
    const locked = list(p.locked);
    const deeper = depth !== 'deep' && own.some((c) => c.depth === 'deep');
    /* An answer to "why" that settles on nothing is not complete, however much was read. */
    const open =
      p.objective === 'price_move' &&
      hypotheses.length > 0 &&
      hypotheses.every((h) => h.status === 'unresolved' || h.status === 'contradicted');
    const state =
      p.support === 'unsupported'
        ? 'unsupported'
        : !read.length
          ? locked.length
            ? 'restricted_dataset'
            : failed.length
              ? 'unavailable_provider'
              : 'unresolved'
          : open
            ? 'unresolved'
            : p.state !== 'covered' || failed.length || empty.length || locked.length
              ? 'partial'
              : 'complete';
    return {
      objective: p.objective,
      label: p.label,
      state,
      stateLabel: COMPLETENESS_STATES[state],
      capabilities: own.map((c) => c.id),
      acquisition: { read, empty, failed, locked, notRead: list(p.missing) },
      calculations: {
        done: done.map((r) => r.title),
        notPossible: mine.filter((r) => r.status !== 'measured').map((r) => `${r.title}: ${r.why}`),
      },
      limitations: [p.limit, ...own.map((c) => c.gap)].filter((x, i, a) => x && a.indexOf(x) === i),
      addressed: read.length > 0 && p.support !== 'unsupported',
      furtherResearch: Boolean(deeper || failed.length || locked.length),
    };
  });
}

/** The parts a reader should be told about, in one sentence each. Nothing when all is complete. */
export function disclosures(records) {
  return records
    .filter((r) => r.state !== 'complete')
    .map((r) => {
      const what = r.label.toLowerCase();
      return (
        {
          partial: r.acquisition.failed.length
            ? `Part of the evidence on ${what} did not arrive in time.`
            : `The evidence on ${what} covers part of the question.`,
          unsupported: `Ezana has no data that answers the part on ${what}.`,
          unavailable_provider: `The source for ${what} did not answer. Asking again later may help.`,
          restricted_dataset: `The evidence on ${what} is not included in your plan.`,
          unresolved: `The evidence does not settle the part on ${what}.`,
        }[r.state] || null
      );
    })
    .filter(Boolean);
}
