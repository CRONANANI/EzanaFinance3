/**
 * What Sonar understood, said as one of six states (Phase VIII-B, Dec 29 2026).
 *
 * Reading a question ends with an objective, but an objective alone does not say how it was reached. A question read
 * from one loose word and one read from its exact terms looked the same downstream. This names the difference, and the
 * assumption that was made when there was one, so the answer can state it and learning can count it.
 *
 * It decides nothing new: resolve-intent.js and uncertainty.js read the question, this describes the outcome. Pure.
 */
import { OBJECTIVES } from './research-intent.js';

export const INTERPRETATION_VERSION = 'interpretation-v1';
export const INTERPRETATION = {
  clear: 'One objective, understood',
  several_compatible: 'Several objectives that are answered together',
  competing: 'Two readings fit about as well',
  partial: 'Part of the question was understood',
  unsupported: 'It asks for something Ezana has no data or method for',
  needs_clarification: 'The answer depends on what was meant',
};
/** The states in which an answer may be given without saying how the question was read. */
export const CONFIDENT = new Set(['clear', 'several_compatible']);

const PARTS = new Set(['part_not_covered', 'parts_not_separated', 'supposition_not_covered']);
const label = (id) => OBJECTIVES[id]?.label.toLowerCase() || null;

/**
 * @param {object} reading  resolve-intent.js resolveIntent(), or readResearchIntent() alone
 * @returns {{ version, state, objectives: string[], assumption: string|null, missing: string[], confident: boolean }}
 */
export function interpretationOf(reading) {
  if (!reading) return null;
  const r = reading.resolution || {};
  const objectives = [reading.primary, ...(reading.secondary || [])].filter(Boolean);
  const missing = (reading.limits || []).map((l) => l.id);
  const [a, b] = objectives.map(label);
  const at = (state, assumption = null) => ({
    version: INTERPRETATION_VERSION,
    state,
    objectives,
    assumption,
    missing,
    confident: CONFIDENT.has(state) && !assumption,
  });
  if (reading.primary === 'definition') return at('clear');
  if (reading.unsupportedOnly) return at('unsupported');
  if (r.uncertainty?.kind === 'objective' || (reading.ambiguity && !reading.primary))
    return at('needs_clarification');
  if (!reading.primary) return at('partial');
  if (missing.length) return at('partial');
  if (r.uncertainty?.kind === 'several' || r.modelReason === 'readings_conflict')
    return at('competing', `Read mainly as a question about ${a}.`);
  if (r.open === 'competing' && r.stage === 'rules' && b)
    return at('competing', `Read mainly as a question about ${a}, and also about ${b}.`);
  if (reading.ambiguity)
    return at('partial', 'Read without a company, fund or portfolio, because none was named.');
  if (reading.carried)
    return at('partial', `Read as a follow-up to the question before, about ${a}.`);
  if (PARTS.has(r.modelReason)) return at('partial', `Read as a question about ${a}.`);
  if (reading.status === 'tentative' || r.stage === 'tentative')
    return at('partial', `Read as a question about ${a}.`);
  return at(objectives.length > 1 ? 'several_compatible' : 'clear');
}

/** The assumption as a line for the reader, or null. One that only repeats an existing notice is left out. */
export const assumptionNote = (x, { ambiguity = false } = {}) =>
  x?.assumption && !ambiguity
    ? `${x.assumption} Ask again in other words if you meant something else.`
    : null;
