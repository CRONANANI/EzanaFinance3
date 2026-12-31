import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { fetchAllChipsAwards, toAwardRow } from '@/lib/ingest/chips/usaspending';
import { bustIndustryCache, upsertAndMatch } from '@/lib/ingest/chips/persist';
import { cronRoute } from '@/lib/cron/with-cron-lock';

/**
 * Weekly: CHIPS Incentives awards (Assistance Listing 11.037) from
 * USAspending into public.chips_awards, matched to the industry registry.
 * Unmatched recipients and facilities wait in industry_review_queue;
 * nothing unreviewed reaches Sonar.
 *   curl -H "Authorization: Bearer <cron secret>" https://ezana.world/api/cron/chips-usaspending
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

async function run(request) {
  const admin = getAdminClient();
  try {
    const read = await fetchAllChipsAwards();
    const rows = read.map(toAwardRow).filter((r) => r.source_record_id && r.recipient_name);
    const ctx = await upsertAndMatch(admin, rows);
    bustIndustryCache('semiconductors');
    return NextResponse.json({
      ok: true,
      ...ctx,
      errors: [...(read.failed || []), ...ctx.errors].slice(0, 10),
    });
  } catch (e) {
    console.error('[cron/chips-usaspending] failed:', e?.message);
    return NextResponse.json(
      { ok: false, error: String(e?.message || e).slice(0, 300) },
      { status: 502 },
    );
  }
}

export const GET = cronRoute('chips-usaspending', run, { ttlSeconds: 360 });
