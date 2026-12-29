/**
 * Sonar message actions (Dec 6 2026): the pure parts of the bar under a Sonar answer
 * (components/sonar/message-actions). No React, no network, so the rules are testable
 * (scripts/check-sonar-message-actions.mjs).
 *
 *   versionsFor   earlier answers to the same question: the version switcher
 *   *Text         the plain text an answer carries, for Copy and Read aloud
 *   feedbackBody  a press of the bar as a POST /api/sonar/research/feedback body, or null
 */

/** A question as compared for versions: case, spacing and closing punctuation ignored. */
export function normalizeQuestion(q) {
  return String(q || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[\s?.!]+$/, '')
    .trim();
}

/**
 * The answers to one question, oldest first, and the shown one's place among them.
 * entries: [{ id, question, at }] (the session thread or the Companion's entries).
 * The current answer is always a version, even before it has joined the list.
 */
export function versionsFor(entries, question, currentId) {
  const key = normalizeQuestion(question);
  const list = (Array.isArray(entries) ? entries : [])
    .filter((e) => e?.id && key && normalizeQuestion(e.question) === key)
    .slice()
    .sort((a, b) => (a.at || 0) - (b.at || 0) || String(a.id).localeCompare(String(b.id)));
  if (currentId && !list.some((e) => e.id === currentId))
    list.push({ id: currentId, question, at: Infinity });
  const index = Math.max(
    0,
    list.findIndex((e) => e.id === currentId),
  );
  return { list, index };
}

/* Citation markers, keyword tags and markdown emphasis are for the page, not for a clipboard
   or a voice: [1], [S3], [E12], [[kw:...]], **bold**. */
export function plain(text) {
  return String(text || '')
    .replace(/\[\[kw:([^\]|]*)(?:\|[^\]]*)?\]\]/g, '$1')
    .replace(/\s*\[(?:[A-Z]{0,2}\d+(?:\s*,\s*[A-Z]{0,2}\d+)*)\]/g, '')
    .replace(/\*\*|__/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const join = (parts) =>
  parts
    .map((p) => plain(p))
    .filter(Boolean)
    .filter((p, i, all) => all.indexOf(p) === i)
    .join('\n\n');

const findingLine = (f) => {
  if (!f) return '';
  if (typeof f === 'string') return `- ${f}`;
  const head = f.title || f.text || '';
  const body = f.explanation && f.explanation !== head ? `: ${f.explanation}` : '';
  return head || body ? `- ${head}${body}` : '';
};

/** A quick ping or country answer (the band's `live`). */
export function pingText(live) {
  if (!live) return '';
  const takeaways = (live.takeaways || []).map(findingLine).filter(Boolean).join('\n');
  return join([live.headline, live.summary, live.answer, takeaways]);
}

/** A standard or deep research run (useResearchStream state). */
export function researchText(state) {
  const report = state?.report;
  if (!report && !state?.run) return '';
  const findings = (report?.keyFindings || []).map(findingLine).filter(Boolean).join('\n');
  return join([state?.run?.headline, report?.executiveConclusion?.text, findings]);
}

/** An adaptive report: its thread carries the headline and the summary it answered with. */
export function adaptiveText(report) {
  if (!report) return '';
  return join([report.thread?.headline, report.thread?.summary]);
}

/** A Companion answer (lib/sonar/companion/view.js). */
export function companionText(v) {
  if (!v) return '';
  const findings = (v.findings || []).map(findingLine).filter(Boolean).join('\n');
  return join([v.headline, v.summary, findings]);
}

/* The bar's reasons, each mapped to a kind the feedback route stores (engine/telemetry.js
   FEEDBACK_KINDS). "Other" keeps the reader's words in the note. */
export const SONAR_REASONS = [
  ['Misread my question', 'misunderstood'],
  ['Not accurate', 'incorrect_finding'],
  ['Missed something', 'incomplete'],
  ['Not deep enough', 'insufficient_depth'],
  ['Too much detail', 'too_detailed'],
  ['Outdated data', 'outdated_evidence'],
  ['Unhelpful chart', 'unhelpful_chart'],
  ['Other', 'other'],
];
export const SONAR_REASON_LABELS = SONAR_REASONS.map(([label]) => label);
const RUN_ID = /^[0-9a-f-]{36}$/i;

/** Whether a run can take feedback at all (the route needs a stored research run). */
export const canRate = (runId) => RUN_ID.test(String(runId || ''));

/**
 * A press of the bar as a feedback body, or null when nothing should be sent:
 *   up            helpful
 *   down + reason the reason's kind (Other with the reader's words as the note)
 *   down alone    nothing yet: the row asks for a reason, and Send posts it
 *   null          nothing: a stored signal is not taken back
 */
export function feedbackBody(runId, kind, reason) {
  if (!canRate(runId)) return null;
  if (kind === 'up') return { runId, kind: 'helpful' };
  if (kind !== 'down' || !reason) return null;
  const hit = SONAR_REASONS.find(([label]) => label === reason);
  if (hit) return { runId, kind: hit[1], note: hit[0] === 'Other' ? null : hit[0] };
  return { runId, kind: 'other', note: String(reason).slice(0, 1000) };
}
