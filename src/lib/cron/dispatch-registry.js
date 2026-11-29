/**
 * Jobs run by the ingestion dispatcher (/api/cron/dispatch, one Vercel cron every minute).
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

export const DISPATCH_JOBS = [
  {
    id: 'sync-company-industry',
    path: '/api/cron/sync-company-industry?max=1200',
    schedule: '0 * * * *',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 1,
  },
  /* Sonar 6.4 hardening: stored daily closes for valuation screens (FMP quotes after the
     US close). Off until SONAR_PRICE_SYNC is set: about 6,000 quotes a trading day is an
     FMP budget decision for the owner. */
  {
    id: 'sync-screen-prices',
    path: '/api/cron/sync-screen-prices?max=1500',
    schedule: '15,45 21,22,23 * * 1-5',
    group: 'fmp',
    groupLimit: 1,
    retries: 1,
    enabledEnv: 'SONAR_PRICE_SYNC',
  },

  /* Sonar 6.5.2 final activation, owner-approved one-off data loads (Nov 29 2026). Each runs
     once (dated schedule, `until` the end of the day) through the dispatcher, which supplies
     the cron credential, so no secret is handled by hand. Remove after verification.
     docs/SONAR_6_5_2_FINAL_ACTIVATION.md sections 5, 6, 7 and 9. */
  {
    id: 'sonar652-sec-revenue',
    enabled: false, // paused Nov 29 2026 10:3x UTC pending gates (owner review)
    path: '/api/cron/ingest-fundamentals?backfill=1&predecessors=1&tickers=XOM,DMRC,XPRO&metrics=revenue',
    schedule: '20 11 29 11 *',
    until: '2026-11-29T23:59:00Z',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  },
  {
    id: 'sonar652-usaspending-count',
    enabled: false, // paused Nov 29 2026 10:3x UTC pending gates (owner review)
    path: '/api/cron/backfill-usaspending?mode=count',
    schedule: '25 11 29 11 *',
    until: '2026-11-29T23:59:00Z',
    group: 'usaspending',
    groupLimit: 1,
    retries: 0,
  },
  {
    id: 'sonar652-sec-metrics-a',
    enabled: false, // paused Nov 29 2026 10:3x UTC pending gates (owner review)
    path: '/api/cron/ingest-fundamentals?backfill=1&predecessors=1&tickers=XOM,DMRC,XPRO&metrics=operating_income,eps_diluted,operating_cash_flow,capex,rd_expense,sbc',
    schedule: '20 12 29 11 *',
    until: '2026-11-29T23:59:00Z',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  },
  {
    id: 'sonar652-sec-metrics-b',
    enabled: false, // paused Nov 29 2026 10:3x UTC pending gates (owner review)
    path: '/api/cron/ingest-fundamentals?backfill=1&predecessors=1&tickers=XOM,DMRC,XPRO&metrics=depreciation,rpo,receivables,purchase_obligations,cash,long_term_debt',
    schedule: '40 12 29 11 *',
    until: '2026-11-29T23:59:00Z',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  },
  {
    id: 'sonar652-sec-metrics-c',
    enabled: false, // paused Nov 29 2026 10:3x UTC pending gates (owner review)
    path: '/api/cron/ingest-fundamentals?backfill=1&predecessors=1&tickers=XOM,DMRC,XPRO&metrics=debt_noncurrent,debt_current_portion,short_term_borrowings,debt_and_leases_noncurrent,line_of_credit,shares_outstanding',
    schedule: '20 13 29 11 *',
    until: '2026-11-29T23:59:00Z',
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  },
  {
    id: 'sonar652-award-pilot-fy2026',
    enabled: false, // paused Nov 29 2026 10:3x UTC pending gates (owner review)
    path: '/api/cron/backfill-usaspending?startFy=2026&endFy=2026&maxPages=25',
    schedule: '*/10 14 29 11 *',
    until: '2026-11-29T23:59:00Z',
    group: 'usaspending',
    groupLimit: 1,
    retries: 0,
  },
];
