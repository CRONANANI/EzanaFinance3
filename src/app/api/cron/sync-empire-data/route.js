/**
 * @fileoverview
 * Scheduled entry point that runs the Empire Rankings multi-source sync.
 * Invoked weekly by Vercel Cron (see `vercel.json`) at 06:00 UTC on Monday
 * — economic indicators update monthly-to-annually, so daily polling would
 * waste API budget without changing results.
 *
 * Auth: requires `Authorization: Bearer $CRON_SECRET`. The same header is
 * used for ad-hoc backfill via curl.
 *
 * Backfill example (resumable; re-run until the response says complete):
 *     curl -H "Authorization: Bearer $CRON_SECRET" \
 *          https://<host>/api/cron/sync-empire-data?yearStart=2001
 * A whole-history backfill does not fit one 300 s function: prefer the
 * bounded, resumable runner on a workstation (scripts/empire-live.mjs).
 *
 * Params: publish=0 skips the publication step (all but the last window of
 * a backfill); wgi=0 skips the Worldwide Governance Indicators refresh, which
 * otherwise runs after the World Bank sync when time remains (shadow store,
 * last 8 years; never touches the composite).
 */

import { NextResponse } from 'next/server';
import { syncAllSources } from '@/lib/empire/sync';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { withIngestRun } from '@/lib/ingest-runs';
import { getServerSupabase } from '@/lib/supabase/server';
import { ingestWgi } from '@/lib/empire/wgi';
import { readEmpireRegistry } from '@/lib/empire-public-store';

const WGI_TIME_LEFT_MS = 150_000;

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes; the sync stops starting indicators at ~230 s

function parseYear(value) {
  if (value == null) return undefined;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : undefined;
}

async function run(request) {
  const sp = new URL(request.url).searchParams;
  /* yearStart given = backfill (resumable: indicators left over are deferred
     to the next run); omitted = incremental, the last 8 years. */
  const yearStart = parseYear(sp.get('yearStart'));
  const yearEnd = parseYear(sp.get('yearEnd'));
  if (yearStart != null && (yearStart < 1960 || (yearEnd != null && yearEnd < yearStart))) {
    return NextResponse.json({ ok: false, error: 'Invalid year range.' }, { status: 400 });
  }

  try {
    const startedAt = Date.now();
    const result = await syncAllSources({ yearStart, yearEnd, publish: sp.get('publish') !== '0' });
    if (sp.get('wgi') !== '0' && Date.now() - startedAt < WGI_TIME_LEFT_MS) {
      try {
        const supabase = getServerSupabase();
        const registry = await readEmpireRegistry(supabase);
        const wgi = await ingestWgi(supabase, {
          codes: new Set(registry.map((c) => c.code)),
          yearStart: new Date().getUTCFullYear() - 8,
        });
        result.wgi = { complete: wgi.complete, rowsWritten: wgi.rowsWritten };
      } catch (err) {
        result.wgi = { complete: false, error: String(err?.message || err).slice(0, 200) };
      }
    }
    /* Partial runs answer 200 with ok:false: logged as 'partial' with what is
       pending, the snapshot stays on the last complete refresh. */
    return NextResponse.json(result, { status: result.status === 'failed' ? 500 : 200 });
  } catch (err) {
    console.error('[cron/sync-empire-data] failed:', err);
    return NextResponse.json(
      { ok: false, status: 'failed', error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

const handler = withIngestRun('empire-sync', run);
export const GET = cronRoute('sync-empire-data', handler, { ttlSeconds: 360 });
export const POST = cronRoute('sync-empire-data', handler, { ttlSeconds: 360 });
