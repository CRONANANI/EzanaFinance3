/**
 * Award-universe backfill controls (Sonar 6.5.2 final activation, Nov 29 2026).
 *
 * Pure helpers for /api/cron/backfill-usaspending. The route walks FY2008-FY2026 month by
 * month against USAspending spending_by_award, which refuses to page past page*limit = 10,000.
 * Before this release a month that reached the ceiling was logged and SKIPPED, the counter
 * landed in detail.reasons.month_capped, and the job could still finish with status "done",
 * which the award-scope gate (award-scope.js) would then have read as a complete period.
 *
 * Now:
 *   - a window that reaches the ceiling is split in half by date and both halves are walked
 *     (deterministic: the same window always splits the same way); a single-day window that
 *     still reaches it is recorded as a gap, never silently dropped;
 *   - every exhausted window is reconciled against spending_by_award_count for the same
 *     filter, and the checkpoint keeps the per-window result;
 *   - the job's status says how far it got, and only a fully reconciled walk with no gaps
 *     is "done" (the only status the scope gate accepts as complete).
 *
 * Completion states (backfillState): not_started, partially_ingested, fully_paginated,
 * reconciled, unavailable, failed.
 */

export const AWARD_PAGE_CEILING = 10000;

export const BACKFILL_STATES = [
  'not_started',
  'partially_ingested',
  'fully_paginated',
  'reconciled',
  'unavailable',
  'failed',
];

const DAY_MS = 86400000;
const toMs = (ymd) => Date.parse(`${ymd}T00:00:00Z`);
const toYmd = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Stable key for a window. */
export const windowKey = (win) => `${win.start_date}..${win.end_date}`;

/**
 * Split a date window into two non-overlapping halves that cover it exactly, or null for a
 * single-day window (cannot be narrowed further by date).
 */
export function splitWindow(win) {
  const a = toMs(win?.start_date);
  const b = toMs(win?.end_date);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
  const days = Math.round((b - a) / DAY_MS);
  const mid = a + Math.floor(days / 2) * DAY_MS;
  return [
    { start_date: toYmd(a), end_date: toYmd(mid) },
    { start_date: toYmd(mid + DAY_MS), end_date: toYmd(b) },
  ];
}

/** Reconciliation result for an exhausted window. */
export function reconcileWindow(seen, expected) {
  if (expected == null || !Number.isFinite(Number(expected)))
    return { state: 'fully_paginated', seen, expected: null };
  const exp = Number(expected);
  if (seen === exp) return { state: 'reconciled', seen, expected: exp };
  return { state: 'count_mismatch', seen, expected: exp };
}

/**
 * Advance the walk after the current window finished a page.
 * Input:  { page, resultsLen, hasNext, pageLimit, maxPageIndex, win, pending }
 * Output: { action: 'next_page' | 'window_done' | 'split' | 'gap', pending, slice, page }
 *   window_done / gap: the caller reconciles (window_done) or records a gap, then takes
 *   `slice` (next pending sub-window, or null to advance the month).
 */
export function advanceWindow({
  page,
  resultsLen,
  hasNext,
  pageLimit,
  maxPageIndex,
  win,
  pending,
}) {
  const queue = [...(pending || [])];
  if (resultsLen < pageLimit || !hasNext) {
    return { action: 'window_done', slice: queue.shift() || null, pending: queue, page: 1 };
  }
  if (page >= maxPageIndex) {
    const halves = splitWindow(win);
    if (halves)
      return { action: 'split', slice: halves[0], pending: [halves[1], ...queue], page: 1 };
    return { action: 'gap', slice: queue.shift() || null, pending: queue, page: 1 };
  }
  return { action: 'next_page', slice: win, pending: queue, page: page + 1 };
}

/** Final job status from the per-window record. */
export function finalStatus({ gaps, windows }) {
  if (gaps?.length) return 'done_with_gaps';
  const states = Object.values(windows || {}).map((w) => w?.state);
  if (states.some((s) => s === 'count_mismatch')) return 'done_with_gaps';
  if (states.length && states.every((s) => s === 'reconciled' || s === 'split')) return 'done';
  return 'paginated';
}

/** Completion state of a backfill job from its ingest_progress row (or null). */
export function backfillState(row) {
  if (!row) return 'not_started';
  switch (row.status) {
    case 'done':
      return Number(row?.detail?.reasons?.month_capped) > 0 || row?.detail?.gaps?.length
        ? 'partially_ingested'
        : 'reconciled';
    case 'paginated':
      return 'fully_paginated';
    case 'unavailable':
      return 'unavailable';
    case 'failed':
      return 'failed';
    default:
      return 'partially_ingested';
  }
}
