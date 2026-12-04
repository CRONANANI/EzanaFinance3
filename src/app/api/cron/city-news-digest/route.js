/**
 * @fileoverview
 * Daily and weekly city news digests (Dec 4 2026), once a day from Vercel Cron. Weekly digests
 * go out on Mondays. Articles come from the stored, classified matches; selection is
 * deterministic (src/lib/city-news/notify.js). Auth and single-flight come from cronRoute.
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { deliverDigests } from '@/lib/city-news/notify';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

async function run() {
  const result = await deliverDigests(getAdminClient());
  return NextResponse.json({ ok: !result.error, ...result }, { status: result.error ? 500 : 200 });
}

export const GET = cronRoute('city-news-digest', run, { ttlSeconds: 330 });
export const POST = cronRoute('city-news-digest', run, { ttlSeconds: 330 });
