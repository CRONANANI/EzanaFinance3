/**
 * What a development is, before anything looks for one (Phase VIII-B, Dec 29 2026).
 *
 * A later phase may tell a reader that something changed. This is only the shape of such a record and the check of it,
 * so the datasets and calculations that exist can be read into one form. There is no job, no query, no message and no
 * model call here, and nothing imports it to send anything. When to look, what is large enough, who is told, how, and
 * what may be spent are decisions that have not been made. Pure.
 */
export const DEVELOPMENTS_VERSION = 'developments-v0';
export const STATUS = 'not_running';

const K = (label, needs, privacy) => ({ label, needs, privacy });
/* `needs`: the figures without which a change cannot be called one. `privacy`: whose record it would be. */
export const DEVELOPMENTS = {
  financial: K('A reported figure moved', ['before', 'after', 'period'], 'public'),
  exposure: K('What a portfolio depends on moved', ['before', 'after', 'asOf'], 'owner'),
  guidance: K('Management changed its outlook', ['before', 'after', 'filed'], 'public'),
  regulatory: K('A rule was proposed or made', ['document', 'published'], 'public'),
  positioning: K('Reported institutional holdings moved', ['before', 'after', 'quarter'], 'public'),
  thesis: K('A condition a reader wrote down was met', ['condition', 'value', 'asOf'], 'owner'),
  discovery: K('A comparison came out unusual', ['value', 'usual', 'group'], 'public'),
  contradiction: K('Two sources disagree', ['one', 'other'], 'public'),
};

/**
 * @param {{ kind, subject, facts: object, sources: Array<{ id, date }>, knownOn, owner?: string|null }} d
 * @returns {string[]} what is missing or wrong. Empty: it is a usable record
 */
export function checkDevelopment(d) {
  const k = DEVELOPMENTS[d?.kind];
  if (!k) return ['unknown kind'];
  const out = k.needs.filter((n) => d.facts?.[n] == null).map((n) => `no ${n}`);
  if (!d.subject) out.push('no subject');
  if (!(d.sources || []).some((s) => s?.id && s?.date)) out.push('no dated source');
  if (d.kind === 'contradiction' && (d.sources || []).length < 2) out.push('one source');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.knownOn || ''))) out.push('no day it became known');
  /* Something about one person's holdings always says whose it is. */
  if (k.privacy === 'owner' && !d.owner) out.push('no owner');
  if (k.privacy === 'public' && d.owner) out.push('a public record has no owner');
  /* How large is large is not decided, so a record may not claim it. */
  if (d.material != null) out.push('materiality is not decided here');
  return out;
}
