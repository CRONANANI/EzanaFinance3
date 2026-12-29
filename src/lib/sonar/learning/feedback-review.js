/**
 * What a reviewer makes of one piece of feedback (Phase VIII-B, Dec 29 2026).
 *
 * The reviewer sees its kind, the day and whether it was about one finding. The question, the answer, the reader and the
 * reader's own words stay out, because reading a stranger's research is not needed to sort a report and nobody gave leave
 * for it. Sorting changes no lesson: a confirmed weakness becomes a candidate only when a reviewer writes one
 * (author.js) or when it is seen often enough (propose.js). Pure.
 */
import { scanPrivacy } from './schema.js';

export const FEEDBACK_CLASSES = {
  unreviewed: 'Not looked at',
  confirmed_weakness: 'A weakness, confirmed',
  suspected_weakness: 'May be a weakness',
  source_limitation: 'A limit of the source',
  personal_preference: 'A personal preference',
  duplicate: 'Said before',
  unsubstantiated: 'Nothing found to support it',
  resolved: 'Dealt with',
};
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** @returns {{ ok: true, args } | { ok: false, error }} */
export function cleanReview(body) {
  const no = (error) => ({ ok: false, error });
  if (!ID.test(String(body?.id || ''))) return no('Name one piece of feedback.');
  if (!FEEDBACK_CLASSES[body.to] || body.to === 'unreviewed') return no('Choose what it is.');
  const reason = String(body.reason || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
  if (reason.length < 10) return no('Give a reason of at least ten characters.');
  if (scanPrivacy(reason).length) return no('Leave personal details out of the reason.');
  return { ok: true, args: { p_id: body.id, p_class: body.to, p_reason: reason } };
}

/** One row as the page shows it. The note is only said to exist. */
export const feedbackRow = (f) => ({
  id: f.id,
  kind: f.kind,
  on: String(f.created_at).slice(0, 10),
  finding: Boolean(f.finding_id || f.evidence_id),
  noted: Boolean(f.note),
  state: f.review_class || 'unreviewed',
  label: FEEDBACK_CLASSES[f.review_class] || FEEDBACK_CLASSES.unreviewed,
  reason: f.review_reason || null,
});
