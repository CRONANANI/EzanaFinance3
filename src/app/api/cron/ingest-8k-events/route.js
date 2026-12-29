import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { ingestEvents } from '@/lib/filings/events-8k';
import { notThere } from '@/lib/filings/store';
import { secRequestCount } from '@/lib/sec-edgar';

/**
 * GET /api/cron/ingest-8k-events
 *
 * Form 8-K filings of the S&P 500 for two years, and who leaves and joins according to item 5.02. Resumable, newest
 * first, by rule and without a model. Does nothing until 20261229160000_company_filing_events has been applied.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const RUN_BUDGET_MS = 260_000;

async function run() {
  const started = Date.now();
  const admin = getAdminClient();
  const { error } = await admin.from('index_companies').select('cik').limit(1);
  if (error)
    return NextResponse.json(
      notThere(error)
        ? { ok: true, skipped: true, reason: 'the tables are not there yet' }
        : { ok: false, error: error.message },
      { status: notThere(error) ? 200 : 500 },
    );
  const { errors, ...stats } = await ingestEvents({
    admin,
    left: () => RUN_BUDGET_MS - (Date.now() - started),
  });
  return NextResponse.json({
    ok: errors.length === 0,
    ...stats,
    sec_requests: secRequestCount(),
    failures: errors.length,
    errors: errors.slice(0, 20),
  });
}

export const GET = cronRoute('ingest-8k-events', run, { ttlSeconds: 330 });
