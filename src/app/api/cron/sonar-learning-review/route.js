import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { reviewLearning } from '@/lib/sonar/learning/review';

/**
 * GET /api/cron/sonar-learning-review
 *
 * Phase VIII (Dec 29 2026): records recurring weaknesses as rows for a person to work on (docs/security/sql/21). It
 * changes no answer, no lesson and no plan. Running it twice adds nothing. Without the tables it does nothing.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

async function run() {
  const admin = getAdminClient();
  const { error: gone } = await admin.from('sonar_learning_candidates').select('id').limit(1);
  if (gone) {
    const absent = ['42P01', 'PGRST205'].includes(gone.code);
    return NextResponse.json(
      absent
        ? { ok: true, skipped: true, reason: 'SQL 21 has not been run' }
        : { ok: false, error: gone.message },
      { status: absent ? 200 : 500 },
    );
  }
  const { runs, readers, rows } = await reviewLearning(admin);
  let written = 0;
  for (let i = 0; i < rows.length; i += 100) {
    const { data, error } = await admin.rpc('sonar_learning_observe', {
      p_rows: rows.slice(i, i + 100),
    });
    if (error) throw new Error(error.message);
    written += data || 0;
  }
  return NextResponse.json({ ok: true, runs, readers, patterns: rows.length, written });
}

export const GET = cronRoute('sonar-learning-review', run, { ttlSeconds: 300 });
