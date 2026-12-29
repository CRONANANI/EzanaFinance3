/**
 * A candidate that a person wrote (Phase VIII-B, Dec 29 2026).
 *
 * Counting finds what happens often. It does not find a wrong formula, which happens every time and complains never,
 * or a question that a test read wrongly. A reviewer can propose those. Such a candidate says who found it and on what
 * basis, carries no counts, and passes the same evaluation and approval as any other. It is never taken for something
 * readers were seen to need. Pure.
 */
import { contractFor } from './evaluation.js';
import { LEARNING_DOMAINS, impactOf, touchesForbidden } from './domains.js';
import { WEAKNESSES } from './weaknesses.js';
import { scanInjection, scanPrivacy } from './schema.js';

export const AUTHOR_VERSION = 'learning-author-v1';
export const BASIS = {
  independent_finding: 'Found by someone who did not write the method',
  methodology_review: 'A review of the financial method',
  regression: 'A test that used to pass',
  semantic_evaluation: 'A question that an evaluation read wrongly',
  architecture_limit: 'A limit of how research is built',
  calculation_error: 'A calculation that can be shown to be wrong',
};
/* These come with a proof. The others are a reviewer's reading. */
const PROVEN = new Set(['regression', 'calculation_error', 'semantic_evaluation']);
const clean = (v, n) =>
  String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);
const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * @param {object} body  { weakness, about, change, risk, basis, reference, reason }
 *   reference  where it can be seen: a test, a document or a benchmark case. Never a run or a reader
 * @returns {{ ok: true, row, reason } | { ok: false, error }}
 */
export function cleanAuthored(body, { versions = {} } = {}) {
  const no = (error) => ({ ok: false, error });
  const b = body && typeof body === 'object' ? body : {};
  const w = WEAKNESSES[b.weakness];
  if (!w || !LEARNING_DOMAINS[w.domain] || b.weakness === 'restricted_by_plan')
    return no('Choose the weakness it is about.');
  if (!BASIS[b.basis]) return no('Say how it was found.');
  const about = clean(b.about, 60);
  const change = clean(b.change, 400);
  const risk = clean(b.risk, 300);
  const reference = clean(b.reference, 200);
  const reason = clean(b.reason, 500);
  if (about.length < 3) return no('Say what it is about, in a few words.');
  if (change.length < 20) return no('Describe the change in at least twenty characters.');
  if (risk.length < 10) return no('Name what the change could break.');
  if (reference.length < 3) return no('Name the test, document or case where it can be seen.');
  if (reason.length < 10) return no('Give a reason of at least ten characters.');
  const text = [about, change, risk, reference, reason].join('\n');
  if (scanPrivacy(text).length) return no('Leave personal details, ids and keys out.');
  if (scanInjection(text).length) return no('Describe the change, not a step around the review.');
  if (touchesForbidden(`${change} ${about}`))
    return no('Sign-in, permissions, plans, licences and spending are never learned.');
  const impact = impactOf(w.domain);
  const evaluation = contractFor(impact);
  if (!evaluation) return no('This is never learned.');
  return {
    ok: true,
    reason,
    row: {
      id: `authored-${slug(`${b.weakness}-${about}`)}`.slice(0, 80).replace(/-$/, ''),
      weakness: b.weakness,
      domain: w.domain,
      impact,
      certainty: PROVEN.has(b.basis) ? 'confirmed' : 'suspected',
      proposed_change: change,
      basis: b.basis,
      reference,
      versions,
      limitations: [
        'Proposed by a reviewer. It was not counted in use, so how often it happens is not known.',
      ],
      risks: [risk],
      evaluation,
      scope: { readers: 'testers' },
    },
  };
}
