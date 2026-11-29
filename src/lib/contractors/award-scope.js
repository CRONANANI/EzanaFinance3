/**
 * Scope of the award-level contract table (Sonar 6.5.2 production closure, Nov 28 2026).
 *
 * The production audit (docs/SONAR_6_5_2_PRODUCTION_AUDIT.md) found that
 * usaspending_contract_awards / contract_awards_resolved is an INCREMENTAL feed: rows synced
 * since 2026-07-19 by /api/cron/ingest-usaspending, each run capped at 10,000 awards by the
 * USAspending search API, with no completed historical backfill (/api/cron/backfill-usaspending
 * has no checkpoint). It is a sample of recently active awards, not every award of a period:
 * for example 44 RTX awards totalling $11.4M against $31.4B for RTX in the FY2025 warehouse
 * history. So, for any period the backfill has not completed:
 *   - the presence of an award is evidence (a company with an award in the window has one);
 *   - the absence of an award is NOT evidence (unknown, never a confirmed zero);
 *   - sums over the table are lower bounds, not totals, and are not published as ratios;
 *   - no company-period can be complete for transaction-level obligation flows.
 *
 * Read from public.ingest_progress (the ingest jobs' own checkpoints). When no ingestion
 * metadata exists at all (test databases), the scope is "undeclared" and callers keep their
 * earlier behaviour with a stated limitation.
 */
import { federalFiscalYearOf } from './transactions.js';
import { backfillState } from './award-backfill.js';

const INCREMENTAL_CAP = 10000;

/** Fiscal years a backfill job row covers, or null. */
function coveredYears(row) {
  const m = String(row?.job || '').match(/^backfill-usaspending(?::fy(\d{4})-(\d{4}))?$/);
  if (!m) return null;
  /* Only a reconciled walk with no capped windows covers its years. The route stores its
     capped-month counter in detail.reasons.month_capped (6.5.2 closure read the wrong key)
     and, from the final activation, single-day gaps in detail.gaps. */
  if (backfillState(row) !== 'reconciled') return null;
  if (row?.detail?.capped?.length || row?.detail?.month_capped?.length) return null;
  const range = row?.detail?.fy_range;
  if (Array.isArray(range) && range.length === 2) return [Number(range[0]), Number(range[1])];
  return m[1] ? [Number(m[1]), Number(m[2])] : [2008, 2026];
}

/**
 * Pure: scope of the award table for a period from ingest_progress rows.
 * -> { declared, complete, reason, incremental: { window, lastIngested, capped } | null }
 */
export function scopeFromProgress(rows, period) {
  const list = (rows || []).filter((r) => /usaspending/.test(String(r?.job || '')));
  if (!list.length)
    return {
      declared: false,
      complete: null,
      reason: 'no ingestion metadata for the award table',
      incremental: null,
    };
  const inc = list.find((r) => r.job === 'incremental-usaspending') || null;
  const incremental = inc
    ? {
        window: inc.detail?.window || null,
        lastIngested: inc.detail?.last_run_ingested ?? null,
        capped: Number(inc.detail?.last_run_ingested) >= INCREMENTAL_CAP * 0.99,
      }
    : null;
  const fyFrom = federalFiscalYearOf(period?.from);
  const fyTo = federalFiscalYearOf(period?.to);
  const ranges = list.map(coveredYears).filter(Boolean);
  const covered = fyFrom && fyTo && ranges.some(([a, b]) => a <= fyFrom && b >= fyTo);
  if (covered) return { declared: true, complete: true, reason: null, incremental };
  return {
    declared: true,
    complete: false,
    reason: `the award table has no completed historical backfill for FY${fyFrom}${fyTo !== fyFrom ? `-FY${fyTo}` : ''}; it holds recently active awards from the incremental feed${incremental?.capped ? ', whose runs reach the 10,000-award search cap' : ''}`,
    incremental,
  };
}

/** Server: read the ingest checkpoints once. Errors give an undeclared scope. */
export async function readAwardScope(admin, period) {
  try {
    const { data, error } = await admin
      .from('ingest_progress')
      .select('job, fiscal_year, status, detail, cursor_date')
      .like('job', '%usaspending%')
      .limit(50);
    if (error)
      return {
        declared: false,
        complete: null,
        reason: 'ingestion metadata unreadable',
        incremental: null,
      };
    return scopeFromProgress(data || [], period);
  } catch {
    return {
      declared: false,
      complete: null,
      reason: 'ingestion metadata unreadable',
      incremental: null,
    };
  }
}
