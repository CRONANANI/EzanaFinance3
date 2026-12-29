/**
 * Whether what a question asks can be established, as one of nine states (Phase VIII-B, Dec 29 2026).
 *
 * "Not covered" used to stand for a missing dataset, a method Ezana does not have, a plan limit and a source that was
 * down. They call for different answers, so they have different names. Built from what the run recorded: the parts
 * (completeness.js), the missing data the question named (research-intent.js LIMITS), the readiness of each dataset and
 * whether a subject was found. Pure.
 */
import { DATASET } from '../readiness/contracts.js';

export const EVIDENCE_STATE_VERSION = 'evidence-state-v1';
export const EVIDENCE_STATES = {
  available: 'The evidence it needs was read',
  incomplete: 'Part of the evidence was read',
  unavailable_evidence: 'Ezana covers this, and holds nothing for this subject',
  unsupported_method: 'Ezana has no method for this',
  unsupported_dataset: 'Ezana does not have this data',
  restricted: 'Not in the reader’s plan',
  provider_down: 'The source did not answer this time',
  unresolved_entity: 'No company, fund or portfolio was identified',
  incompatible_period: 'The records do not cover the period asked about',
};
/* Data that is missing because no calculation exists for it, whatever is held. */
const METHODS = new Set(['portfolio_simulation']);
const FROM_PART = {
  complete: 'available',
  partial: 'incomplete',
  unsupported: 'unsupported_method',
  unavailable_provider: 'provider_down',
  restricted_dataset: 'restricted',
  unresolved: 'incomplete',
};
const SAYS = {
  unavailable_evidence: (l) =>
    `Nothing was on record here about ${l}, so that part is not established.`,
  unsupported_method: (l) => `There is no method here for ${l}, so that part is not established.`,
  provider_down: (l) =>
    `A source for ${l} did not answer this time. Asking again later may fill it.`,
};

/**
 * @param {{ parts, limits, readiness, subject, from }} q
 *   parts      completenessOf()
 *   limits     the missing data the question named
 *   readiness  [{ id, state }], readiness/state.js
 *   subject    whether a company, fund, group or portfolio was identified
 * @returns {Array<{ about, label, state, stateLabel, says: string|null }>}
 */
export function evidenceStates({ parts = [], limits = [], readiness = [], subject = true } = {}) {
  const row = (about, label, state) => ({
    about,
    label,
    state,
    stateLabel: EVIDENCE_STATES[state],
    says: SAYS[state]?.(String(label).toLowerCase()) || null,
  });
  const out = limits.map((l) =>
    row(l.id, l.label, METHODS.has(l.id) ? 'unsupported_method' : 'unsupported_dataset'),
  );
  for (const p of parts) {
    const read = p.acquisition?.read || [];
    const empty = p.acquisition?.empty || [];
    /* The dataset itself says when it starts after the day asked about (readiness/state.js). */
    const used = readiness.filter((r) =>
      (DATASET[r.id]?.sources || []).some((x) => [...read, ...empty].includes(x)),
    );
    const late = used.length > 0 && used.every((r) => r.state === 'unsupported_period');
    let state = FROM_PART[p.state] || 'incomplete';
    if (late && !['restricted', 'unsupported_method'].includes(state))
      state = 'incompatible_period';
    else if (p.state === 'unresolved' && !read.length)
      state = !subject ? 'unresolved_entity' : 'unavailable_evidence';
    out.push(row(p.objective, p.label, state));
  }
  return out;
}

/** What to add under "what this does not show". Plan limits and named missing data are already said elsewhere. */
export const evidenceNotes = (states, most = 2) =>
  states
    .map((s) => s.says)
    .filter(Boolean)
    .slice(0, most);

/**
 * What may never stand in for what was asked. The first five are held to in code: the reading names the missing data,
 * figure-contract.js checks the written text and macro/as-known.js reads only what was public on the day.
 */
export const NEVER_FOR = [
  { asked: 'short interest', not: '13F holdings', because: 'They list long positions only.' },
  {
    asked: 'revenue from the government',
    not: 'federal obligations',
    because: 'An obligation is a commitment to pay. It becomes revenue as the work is done.',
  },
  {
    asked: 'revenue from one country',
    not: 'revenue from a wider region',
    because: 'The company does not say how much of the region the country is.',
  },
  {
    asked: 'what was known on a past day',
    not: 'today’s revised figure',
    because: 'It was not public then.',
  },
  {
    asked: 'a confirmed company decision',
    not: 'a prediction market price',
    because: 'It is what traders expect.',
  },
];

const PAST =
  /\b(?:in|since|from|during|before|until|as of|back in|by)\s+(?:(?:early|mid|late|the (?:start|end) of|jan\w*|feb\w*|mar\w*|apr\w*|may|june?|july?|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*|q[1-4])[- ]*(?:\d{1,2},? )?)?((?:19|20)\d{2})\b/i;
/** The first day a question about the past names, or null. "since 2012" is January 1, 2012. */
export function pastDayAsked(question, now = new Date()) {
  const y = Number(String(question || '').match(PAST)?.[1]);
  return y && y < now.getUTCFullYear() ? `${y}-01-01` : null;
}
