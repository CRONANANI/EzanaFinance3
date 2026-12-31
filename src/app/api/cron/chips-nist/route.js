import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { fetchNistPages } from '@/lib/ingest/chips/nist';
import { bustIndustryCache, upsertAndMatch } from '@/lib/ingest/chips/persist';
import { cronRoute } from '@/lib/cron/with-cron-lock';

/**
 * Monthly: the NIST CHIPS Program Office awards page (final vs proposed).
 * Honours robots.txt (a disallow logs status 'failed', error 'robots'),
 * 2 s between pages, at most 15 pages. A page that stops parsing fails the
 * run loudly and leaves the stored awards untouched.
 *   curl -H "Authorization: Bearer <cron secret>" https://ezana.world/api/cron/chips-nist
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

async function run(request) {
  const admin = getAdminClient();
  try {
    const { entries, pages, robots } = await fetchNistPages();
    if (robots === 'disallowed') {
      return NextResponse.json({ ok: false, error: 'robots' });
    }
    const ctx = await upsertAndMatch(admin, entries);
    bustIndustryCache('semiconductors');
    return NextResponse.json({ ok: true, pages, ...ctx, errors: ctx.errors.slice(0, 10) });
  } catch (e) {
    console.error('[cron/chips-nist] failed:', e?.message);
    return NextResponse.json(
      { ok: false, error: String(e?.message || e).slice(0, 300) },
      { status: 502 },
    );
  }
}

export const GET = cronRoute('chips-nist', run, { ttlSeconds: 360 });
