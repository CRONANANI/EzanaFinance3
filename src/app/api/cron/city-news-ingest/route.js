/**
 * @fileoverview
 * Market Analysis city news ingestion (Dec 4 2026), every 15 minutes from Vercel Cron.
 * Fetches a bounded, quota-aware slice from GDELT, Marketaux, Finnhub, the verified official
 * feeds and Ezana's own news cache, classifies articles against the city registry, stores the
 * matches and sends breaking alerts to city followers. See src/lib/city-news/ingest.js and
 * docs/market-analysis/CITY_NEWS_ENGINE_ARCHITECTURE.md.
 * Auth and single-flight come from cronRoute (Bearer $CRON_SECRET + lock).
 */
import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { runCityNewsIngest } from '@/lib/city-news/ingest';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;
/* Dec 4 2026: GDELT throttles by IP, and the shared pdx1 egress the rest of the app uses was
   throttled on almost every request (often before Ezana sent one). This route runs from sfo1,
   a different egress pool about 20 ms from the us-west-2 database. */
export const preferredRegion = 'sfo1';

async function run() {
  const result = await runCityNewsIngest(getAdminClient(), {
    log: (provider, info) => console.log('[city-news]', provider, JSON.stringify(info)),
  });
  if (result.gdeltUnplaced?.length) {
    console.log('[city-news] gdelt unplaced', JSON.stringify(result.gdeltUnplaced));
  }
  /* Drop the cached drawer payload of every city whose stored news changed. */
  for (const cityId of result.citiesTouched || []) {
    try {
      revalidateTag(`city-news:${cityId}`, { expire: 0 });
    } catch {
      /* ignore */
    }
  }
  return NextResponse.json(result, {
    status: result.ok || result.reason === 'not_provisioned' ? 200 : 500,
  });
}

export const GET = cronRoute('city-news-ingest', run, { ttlSeconds: 330 });
export const POST = cronRoute('city-news-ingest', run, { ttlSeconds: 330 });
