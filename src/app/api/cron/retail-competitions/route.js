/** Hosted competitions scheduler (every 5 minutes via the cron dispatcher). */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { runHostedCompetitionsCron } from '@/lib/competitions/retail/cron';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function run() {
  let db;
  try {
    db = getAdminClient();
  } catch {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 503 });
  }
  const report = await runHostedCompetitionsCron(db);
  return NextResponse.json({ success: true, ...report });
}

export const GET = cronRoute('retail-competitions', run, { ttlSeconds: 280 });
export const POST = GET;
