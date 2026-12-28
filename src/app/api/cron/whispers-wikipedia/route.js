import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { ingestWikiAttention } from '@/lib/whispers/ingest';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function run() {
  try {
    const result = await ingestWikiAttention(getAdminClient());
    if (result.insertedOrUpdated) revalidateTag('whispers-wikipedia', { expire: 0 });
    return NextResponse.json(
      { ok: !result.partial, result },
      { status: result.partial ? 207 : 200 },
    );
  } catch (error) {
    console.error('[cron/whispers-wikipedia]', error?.message || error);
    return NextResponse.json({ ok: false, error: 'Wikimedia ingestion failed' }, { status: 500 });
  }
}
export const GET = cronRoute('whispers-wikipedia', run, { ttlSeconds: 1800 });
