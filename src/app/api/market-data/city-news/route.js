import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getAdminClient } from '@/lib/supabase';
import { cityNewsPayload } from '@/lib/city-news/read';
import { resolveCityId } from '@/lib/city-news/subscriptions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/market-data/city-news?city=<id>
 *
 * Dec 4 2026: the city drawer's feed. Reads the classified matches the ingestion cron stores
 * (src/lib/city-news), split into city-specific, regional market and related-company sections,
 * each article with its publisher, publication time (or GDELT's first-seen time, labelled as
 * such), topic and the reason it was placed here. No provider is called per drawer open; before
 * the migration exists a keyless single-city fallback runs and is CDN-cached for 15 minutes.
 * No placeholder article is ever returned: an empty section is empty.
 */
export const GET = withApiGuard(
  async (request) => {
    const { searchParams } = new URL(request.url);
    const cityId = resolveCityId(searchParams.get('city'));
    if (!cityId) return NextResponse.json({ error: 'Unknown city' }, { status: 400 });

    let admin = null;
    try {
      admin = getAdminClient();
    } catch {
      admin = null;
    }
    const payload = await cityNewsPayload(admin, cityId);
    const maxAge = payload.mode === 'live' ? 900 : payload.mode === 'error' ? 30 : 120;
    return NextResponse.json(payload, {
      status: payload.mode === 'error' ? 503 : 200,
      headers: {
        'Cache-Control': `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 4}`,
      },
    });
  },
  { requireAuth: false },
);
