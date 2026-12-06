/**
 * Task progress model (Dec 6 2026): the pure rules behind <TaskProgress>. No timers, no
 * I/O. Steps and statuses come from the real work (an API response, a poll, a stream);
 * this module only normalizes them, merges updates safely and derives the counts,
 * durations and the overall state. It never advances a step by time.
 *
 * Step:  { id, label, status, description?, startedAt?, completedAt?, error? }
 * Task:  { status?, steps }  status is the authoritative overall state when the caller
 *        has one; without it the state is derived from the steps.
 */

export const STEP_STATUSES = ['pending', 'running', 'completed', 'failed', 'cancelled', 'skipped'];
export const TASK_STATUSES = [
  'pending',
  'running',
  'completed',
  'failed',
  'cancelled',
  'timed_out',
  'unauthorized',
];
const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'skipped']);
const RANK = { pending: 0, running: 1, completed: 2, failed: 2, cancelled: 2, skipped: 2 };

export const STATUS_TEXT = {
  pending: 'Pending',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
  skipped: 'Skipped',
  timed_out: 'Still working',
  unauthorized: 'Not available',
};

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
function time(v) {
  if (v == null || v === '') return null;
  const t = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

/** One clean step; unknown statuses read as pending, never as done. */
export function normalizeStep(raw) {
  if (!raw) return null;
  const id = str(raw.id) || str(raw.key);
  if (!id) return null;
  const status = STEP_STATUSES.includes(raw.status) ? raw.status : 'pending';
  return {
    id,
    label: str(raw.label) || str(raw.title) || id,
    status,
    description: str(raw.description),
    startedAt: time(raw.startedAt ?? raw.started_at),
    completedAt: time(raw.completedAt ?? raw.completed_at),
    error: status === 'failed' ? str(raw.error) || null : null,
  };
}

/** Steps in their given order; a repeated id keeps its last occurrence's data in the first slot. */
export function normalizeSteps(list) {
  const order = [];
  const byId = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const s = normalizeStep(raw);
    if (!s) continue;
    if (!byId.has(s.id)) order.push(s.id);
    byId.set(s.id, s);
  }
  return order.map((id) => byId.get(id));
}

/**
 * Merge one progress event into the steps. Safe for duplicates and out-of-order delivery:
 * a step never moves backwards (a late "running" cannot undo "completed"), an event older
 * than the step's last recorded change is ignored, and timestamps only fill in.
 * Event: { stepId, status, at?, error?, label? }
 */
export function applyEvent(steps, event) {
  const id = str(event?.stepId) || str(event?.id);
  if (!id || !STEP_STATUSES.includes(event.status)) return steps;
  const at = time(event.at);
  let found = false;
  const next = steps.map((s) => {
    if (s.id !== id) return s;
    found = true;
    const last = s.completedAt ?? s.startedAt;
    if (TERMINAL.has(s.status) && event.status !== s.status) return s;
    if (RANK[event.status] < RANK[s.status]) return s;
    if (at != null && last != null && at < last && event.status === s.status) return s;
    const out = { ...s, status: event.status };
    if (event.status === 'running' && out.startedAt == null && at != null) out.startedAt = at;
    if (TERMINAL.has(event.status) && out.completedAt == null && at != null) out.completedAt = at;
    if (event.status === 'failed') out.error = str(event.error) || s.error || null;
    return out;
  });
  if (found) return next;
  const added = normalizeStep({
    id,
    label: event.label,
    status: event.status,
    startedAt: event.status === 'running' ? event.at : null,
    completedAt: TERMINAL.has(event.status) ? event.at : null,
    error: event.error,
  });
  return added ? [...next, added] : next;
}

/** Observed duration in ms, only from two real timestamps in order; otherwise null. */
export function durationOf(step) {
  if (!step || !TERMINAL.has(step.status)) return null;
  const a = step.startedAt;
  const b = step.completedAt;
  if (a == null || b == null || b < a) return null;
  return b - a;
}

/** "0.4s", "12s", "2m 05s", "1h 03m". */
export function formatDuration(ms) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  if (ms < 10000) return `${(Math.round(ms / 100) / 10).toFixed(1)}s`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/**
 * Counts and the overall state. `done` counts completed and skipped steps out of all
 * steps. The overall status is the caller's authoritative status when given; otherwise it
 * is derived (a failure or cancellation wins, then running, then completed only when every
 * step finished, else pending).
 */
export function summarize(steps, status) {
  const list = Array.isArray(steps) ? steps : [];
  const done = list.filter((s) => s.status === 'completed' || s.status === 'skipped').length;
  let overall;
  if (TASK_STATUSES.includes(status)) overall = status;
  else if (list.some((s) => s.status === 'failed')) overall = 'failed';
  else if (list.some((s) => s.status === 'cancelled')) overall = 'cancelled';
  else if (list.some((s) => s.status === 'running')) overall = 'running';
  else if (list.length && done === list.length) overall = 'completed';
  else if (done > 0) overall = 'running';
  else overall = 'pending';
  const active = list.find((s) => s.status === 'running') || null;
  const failed = list.find((s) => s.status === 'failed') || null;
  return { done, total: list.length, status: overall, active, failed };
}

/** The sentence a polite live region announces; it changes only when the state changes. */
export function announcement(title, summary) {
  const head = `${title}: ${summary.done} of ${summary.total} complete.`;
  if (summary.status === 'running' && summary.active)
    return `${head} Running: ${summary.active.label}.`;
  if (summary.status === 'failed' && summary.failed)
    return `${head} Failed: ${summary.failed.label}${summary.failed.error ? `, ${summary.failed.error}` : ''}.`;
  return `${head} ${STATUS_TEXT[summary.status] || ''}.`.replace(/\s+\./, '.');
}
