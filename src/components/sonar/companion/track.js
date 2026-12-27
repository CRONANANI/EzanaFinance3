/**
 * Sonar widget events (Dec 27 2026), through the app's own activity log
 * (POST /api/notifications/track, pruned after 30 days). Template ids, page category and
 * position only: never the question's words, a ticker, a portfolio figure or a name. The
 * questions of one page visit are one event, so five questions cost one row. A finding is sent
 * as its id only ("the largest holding is large"), never its value or what it is about.
 */
const EVENTS = new Set([
  'sonar_launcher_click',
  'sonar_questions_shown',
  'sonar_question_click',
  'sonar_question_started',
  'sonar_question_completed',
  'sonar_question_failed',
  'sonar_question_followup',
  'sonar_question_rated',
  'sonar_questions_off',
]);

export function trackSonar(event, data = {}) {
  if (!EVENTS.has(event) || typeof window === 'undefined') return;
  try {
    fetch('/api/notifications/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      keepalive: true,
      body: JSON.stringify({ event_type: event, event_data: data }),
    }).catch(() => {});
  } catch {
    /* analytics never interrupts the reader */
  }
}
