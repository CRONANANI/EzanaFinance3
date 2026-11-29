/**
 * Completion accounting for staged SEC fundamentals backfills (Sonar 6.5.2 final activation,
 * Nov 29 2026).
 *
 * /api/cron/ingest-fundamentals stops on its 240 s run budget. Before this, a run that stopped
 * early answered ok: true with no list of what it skipped. Now every requested metric-period
 * combination is accounted for: a combination is finished only when every concept for that
 * period was fetched (a 404 counts: nobody reported it) and its rows were stored. A ticker-
 * scoped backfill records the result in ingest_progress under backfillJobKey(), with status
 * "done" only when nothing is unfinished and nothing errored; the dispatcher's skip-if-done and
 * dependency gates read that row.
 */

/** Every metric|period a run was asked to do. */
export function requestedCombos(metrics, { durations, instants }) {
  const out = [];
  for (const m of metrics)
    for (const p of m.instant ? instants : durations) out.push(`${m.key}|${p}`);
  return out;
}

/** -> { requested, finished, unfinished: [...], complete } */
export function completionReport(requested, finished, errorCount = 0) {
  const unfinished = requested.filter((c) => !finished.has(c));
  return {
    requested: requested.length,
    finished: requested.length - unfinished.length,
    unfinished,
    complete: unfinished.length === 0 && errorCount === 0,
  };
}

/** ingest_progress job key for a ticker-scoped backfill (order-independent). */
export function backfillJobKey(tickers, metricKeys) {
  const t = [...tickers]
    .map((s) => String(s).toUpperCase())
    .sort()
    .join(',');
  const m = [...metricKeys].sort().join(',');
  return `sec-backfill:${t}:${m}`;
}

/** SEC frame requests a backfill of these metrics makes (periods x concepts). */
export function estimateRequests(metrics, { durations, instants }) {
  return metrics.reduce(
    (n, m) => n + (m.instant ? instants.length : durations.length) * m.concepts.length,
    0,
  );
}

/** Ceiling per staged batch: observed about 0.33 s a request (daily run: ~300 requests in
 *  ~100 s, universe-wide upserts included), so 120 requests is about 40 s, a sixth of the
 *  240 s budget. */
export const MAX_REQUESTS_PER_BATCH = 120;
