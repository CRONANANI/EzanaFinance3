/**
 * Dec 18 2026, owner direction: no job runs more often than every 3 hours. The production
 * project was paused after it reached its Vercel usage cap; the every-minute dispatcher and
 * the 5- to 60-minute jobs were the main compute. The dispatcher now runs at :00 every
 * 3 hours (00, 03, ... 21 UTC) and only fires jobs whose schedule matches those minutes, so
 * every schedule below MUST be minute 0 of an hour divisible by 3. Nothing is lost by the
 * alignment: retail competitions (not yet public) settle every 3 hours, the EDGAR SIC
 * backfill takes about 18 hours instead of 6, Wikipedia views read at 06:00 UTC instead of
 * 06:37, and the price sync (still off) would run once at 21:00 UTC after the close.
 *
 * Jobs run by the ingestion dispatcher (/api/cron/dispatch, one Vercel cron).
 * See dispatch.js for the contract. Adding an ingestion job here costs no Vercel cron slot.
 *
 * Migration audit (Nov 28 2026). Moved here from vercel.json:
 *   - sonar-model-bench lanes 0-5: were six "* * * * *" entries with the same query
 *     strings; each lane keeps its own cron lock (cronRoute locks per query string) and its
 *     own shard, maxDuration 300, lock TTL 300. Same frequency, same lock keys. They answer
 *     { idle } quickly when no suite is active.
 * Added (never scheduled before, so no prior frequency to preserve):
 *   - sync-company-industry: EDGAR SIC backfill, resumable (missing tickers first, then rows
 *     older than 90 days). Hourly at :00, a minute no other SEC job starts on
 *     (they start at :04/:05/:10/:15/:20/:25/:30/:35/:40/:45/:50/:55), 1200 companies a run
 *     at the shared 6-a-second SEC throttle (about 200s). ticker_sectors holds about 6,500
 *     tickers, so the first backfill finishes in about six hours; later runs refresh stale rows.
 * Every other cron stays in vercel.json until audited individually.
 *
 * Fields: id, path (an /api/cron/ route, query allowed), schedule (UTC cron), group and
 * groupLimit (shared upstream concurrency), retries (fast failures only), ackMs (how long
 * the dispatcher waits before reporting a running job as started), until (optional end).
 */
/* Nov 28 2026: the sonar-model-bench lanes are unscheduled. The Anthropic API credits are
   exhausted, so no benchmark that calls a model runs. The route still exists for a manual,
   owner-approved run; re-add the lanes here only with a funded budget. */

/* Sonar 6.5.2 final activation (Nov 29 2026): the one-off data-load jobs (SEC predecessor
   backfill for XOM, DMRC, XPRO; USAspending count; bounded FY2026 award pilot) ran through
   this registry behind database gates and were removed after their results were recorded.
   docs/SONAR_6_5_2_FINAL_ACTIVATION.md section 24. The gate support (gate, skipIfDone in
   dispatch.js, ops_evaluate_gate in the database) stays for future staged jobs. */

/* Phase VI (Dec 28 2026): six years of the cash uses added to METRICS on that day. Each asks once
   every six hours until its ingest_progress row says done, and then never again. Phase VI-B: they were set to
   minutes 20 and 50, which the dispatcher never looks at, so neither had run. */
const cashBackfill = (id, metrics, hours) => ({
  id,
  path: `/api/cron/ingest-fundamentals?backfill=1&metrics=${metrics.join(',')}`,
  schedule: `0 ${hours} * * *`,
  skipIfDone: `sec-backfill:ALL:${[...metrics].sort().join(',')}`,
  group: 'sec-edgar',
  groupLimit: 1,
  retries: 0,
  until: '2027-02-28T00:00:00Z',
});

export const DISPATCH_JOBS = [
  cashBackfill('backfill-cash-uses-1', ['acquisitions', 'capitalized_software'], '3,9,15,21'),
  cashBackfill(
    'backfill-cash-uses-2',
    ['financing_cash_flow', 'dividends_paid', 'buybacks'],
    '0,6,12,18',
  ),
  /* Phase VI-B: guidance, segments and debt from filings. Does nothing until SQL 16 has run. */
  {
    id: 'ingest-company-outlook',
    path: '/api/cron/ingest-company-outlook',
    schedule: '0 3,9,15,21 * * *',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  },
  /* Dec 29 2026: Form 8-K events of the S&P 500 and who leaves or joins. Loads two years over the first runs, then
     answers in a minute or two. */
  {
    id: 'ingest-8k-events',
    path: '/api/cron/ingest-8k-events',
    schedule: '0 */3 * * *',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  },
  /* Counts what a person should look at: refusals, role changes, open tables, failed jobs. */
  {
    id: 'security-watch',
    path: '/api/cron/security-watch',
    schedule: '0 */3 * * *',
    retries: 1,
  },
  /* Phase VII: figures as first reported and as changed later. Does nothing until SQL 17 has run. */
  {
    id: 'ingest-fact-versions',
    path: '/api/cron/ingest-fact-versions',
    schedule: '0 0,6,12,18 * * *',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  },
  /* Phase VIII: recurring Sonar weaknesses become rows a person can work on. Counts only; changes no answer. */
  {
    id: 'sonar-learning-review',
    path: '/api/cron/sonar-learning-review',
    schedule: '0 3 * * *',
    retries: 1,
  },
  /* Dec 31 2026: does the market-data plan answer for what a valuation needs, recent listings included?
     About 40 requests a day; the outcome of each is kept for a person to read. */
  {
    id: 'sonar-provider-check',
    path: '/api/cron/sonar-provider-check',
    schedule: '0 3 * * *',
    group: 'fmp',
    groupLimit: 1,
    retries: 0,
  },
  /* Hosted (retail) competitions, Dec 2026: lifecycle, resting orders during
     market hours, and the after-close valuations and standings. Idempotent;
     answers quickly when there is nothing to do. */
  {
    id: 'retail-competitions',
    path: '/api/cron/retail-competitions',
    schedule: '0 */3 * * *',
    group: 'retail-competitions',
    groupLimit: 1,
    retries: 0,
  },
  {
    id: 'sync-company-industry',
    path: '/api/cron/sync-company-industry?max=1200',
    schedule: '0 */3 * * *',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 1,
  },
  /* Sonar 6.4 hardening: stored daily closes for valuation screens (FMP quotes after the
     US close). Off until SONAR_PRICE_SYNC is set: about 6,000 quotes a trading day is an
     FMP budget decision for the owner. */
  {
    /* Consumer Whispers: daily Wikipedia article views for the curated,
       verified topics (Dec 3 2026). At most 25 articles a run, one request
       each, sequential; re-reads the last 119 complete days for corrections. */
    id: 'whispers-wikipedia',
    path: '/api/cron/whispers-wikipedia',
    schedule: '0 6 * * *',
    retries: 1,
  },
  {
    id: 'sync-screen-prices',
    path: '/api/cron/sync-screen-prices?max=1500',
    schedule: '0 21 * * 1-5',
    group: 'fmp',
    groupLimit: 1,
    retries: 1,
    enabledEnv: 'SONAR_PRICE_SYNC',
  },
];
