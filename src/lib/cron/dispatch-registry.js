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
import { backfillJobKey } from '../sec/backfill-completion.js';

/* Nov 28 2026: the sonar-model-bench lanes are unscheduled. The Anthropic API credits are
   exhausted, so no benchmark that calls a model runs. The route still exists for a manual,
   owner-approved run; re-add the lanes here only with a funded budget. */

/* Sonar 6.5.2 final activation, owner-approved one-off data loads (Nov 29 2026).
   docs/SONAR_6_5_2_FINAL_ACTIVATION.md section 23. The dispatcher supplies the cron credential,
   so no secret is handled by hand. Safeguards:
   - every job expires with `until` (end of Nov 29 2026 UTC), whether or not it ran;
   - recurring slots plus skipIfDone: a job retries hourly until its ingest_progress row is
     "done" (every requested metric-period finished, no error) and then stops;
   - the metric batches are gated on sonar652-sec-revenue-verified and the award pilot on
     sonar652-award-pilot-ready; both are evaluated in the database by ops_evaluate_gate
     (docs/sql/sonar-6-5-2/SQL_06_activation_gates.md) and fail closed;
   - the award pilot has six fixed slots, 12:30 to 12:55 UTC (at most 6 x 25 pages = 15,000 records).
   Remove after verification. */
const UNTIL = '2026-11-29T23:59:00Z';
const SEC_TICKERS = ['XOM', 'DMRC', 'XPRO'];
const secPath = (metrics) =>
  `/api/cron/ingest-fundamentals?backfill=1&predecessors=1&tickers=${SEC_TICKERS.join(',')}&metrics=${metrics.join(',')}`;
/* Each batch at most 120 SEC frame requests (about 40 s observed); see
   scripts/check-sonar-6-5-2-activation.mjs. Together with revenue: all 28 METRICS keys. */
export const SONAR_652_SEC_BATCHES = [
  ['gross_profit', 'operating_income', 'net_income', 'eps_diluted', 'operating_cash_flow'],
  ['capex', 'rd_expense', 'sbc'],
  ['depreciation', 'rpo', 'inventory', 'receivables'],
  ['purchase_obligations', 'assets', 'liabilities', 'equity', 'cash'],
  [
    'long_term_debt',
    'debt_noncurrent',
    'debt_long_term_total',
    'debt_current_portion',
    'debt_current',
  ],
  [
    'short_term_borrowings',
    'commercial_paper',
    'debt_and_leases_noncurrent',
    'line_of_credit',
    'shares_outstanding',
  ],
];
const MINUTES = [12, 17, 22, 27, 32, 37];

export const SONAR_652_ONE_OFF_JOBS = [
  {
    id: 'sonar652-sec-revenue',
    path: secPath(['revenue']),
    schedule: '20,50 11-22 29 11 *',
    until: UNTIL,
    skipIfDone: backfillJobKey(SEC_TICKERS, ['revenue']),
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  },
  {
    id: 'sonar652-usaspending-count',
    path: '/api/cron/backfill-usaspending?mode=count',
    schedule: '25 11-22 29 11 *',
    until: UNTIL,
    skipIfDone: 'backfill-usaspending:count',
    group: 'usaspending',
    groupLimit: 1,
    retries: 0,
  },
  ...SONAR_652_SEC_BATCHES.map((metrics, i) => ({
    id: `sonar652-sec-metrics-${i + 1}`,
    path: secPath(metrics),
    schedule: `${MINUTES[i]} 12-22 29 11 *`,
    until: UNTIL,
    gate: 'sonar652-sec-revenue-verified',
    skipIfDone: backfillJobKey(SEC_TICKERS, metrics),
    group: 'sec-edgar',
    groupLimit: 1,
    retries: 0,
  })),
  {
    id: 'sonar652-award-pilot-fy2026',
    path: '/api/cron/backfill-usaspending?startFy=2026&endFy=2026&maxPages=25',
    schedule: '30,35,40,45,50,55 12 29 11 *',
    until: UNTIL,
    gate: 'sonar652-award-pilot-ready',
    group: 'usaspending',
    groupLimit: 1,
    retries: 0,
  },
];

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
  ...SONAR_652_ONE_OFF_JOBS,
];
