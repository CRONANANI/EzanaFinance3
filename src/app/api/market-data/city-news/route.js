import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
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
 * such), topic and the reason it was placed here. No provider is called per drawer open.
 * No placeholder article is ever returned: an empty section is empty. A drawer open never starts
 * a GDELT search: GDELT is queried only by the scheduled ingest, and its results are shared.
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
    /* One shared read per city: cached on the server for 5 minutes and dropped by the ingestion
       cron (revalidateTag) as soon as that city's stored news changes. */
    let payload;
    try {
      payload = await unstable_cache(
        async () => {
          const p = await cityNewsPayload(admin, cityId);
          /* Never cache a failure: throwing keeps it out of the cache. */
          if (p.mode === 'error')
            throw Object.assign(new Error('city news unavailable'), { payload: p });
          return p;
        },
        ['city-news-payload', cityId],
        { revalidate: 300, tags: ['city-news', `city-news:${cityId}`] },
      )();
    } catch (e) {
      payload = e?.payload || (await cityNewsPayload(admin, cityId));
    }
    const maxAge = payload.mode === 'error' ? 15 : 60;
    return NextResponse.json(payload, {
      status: payload.mode === 'error' ? 503 : 200,
      headers: {
        'Cache-Control': `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 4}`,
      },
    });
  },
  { requireAuth: false },
);
