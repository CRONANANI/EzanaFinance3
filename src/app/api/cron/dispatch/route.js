import { NextResponse } from 'next/server';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { DISPATCH_JOBS } from '@/lib/cron/dispatch-registry';
import { getAdminClient } from '@/lib/supabase';
import { applyGates, dueJobs, dispatchDue, summarize, validateRegistry } from '@/lib/cron/dispatch';

/**
 * GET /api/cron/dispatch: the ingestion dispatcher (Sonar 6.4 hardening). One Vercel cron,
 * every minute; runs the jobs in dispatch-registry.js that are due this UTC minute. Each job
 * route keeps its own CRON_SECRET check, lock, run log and checkpoint. CRON_SECRET only.
 *   ?only=<job id>  dispatch one registered job now, whatever its schedule (manual run)
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

function originOf(request) {
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL_ENV === 'production' && prod) return `https://${prod}`;
  return new URL(request.url).origin;
}

/** Evaluate the gates and done-keys the due jobs need. Any error leaves them closed. */
async function readGates(jobs) {
  const gates = {};
  const done = {};
  const gateNames = [...new Set(jobs.map((j) => j.gate).filter(Boolean))];
  const doneKeys = [...new Set(jobs.map((j) => j.skipIfDone).filter(Boolean))];
  if (!gateNames.length && !doneKeys.length) return { gates, done };
  const admin = getAdminClient();
  for (const name of gateNames) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const { data, error } = await admin.rpc('ops_evaluate_gate', { p_name: name });
      gates[name] = !error && data === true;
    } catch {
      gates[name] = false;
    }
  }
  if (doneKeys.length) {
    try {
      const { data, error } = await admin
        .from('ingest_progress')
        .select('job, status')
        .in('job', doneKeys);
      if (!error) for (const r of data || []) done[r.job] = r.status === 'done';
    } catch {
      /* not done */
    }
  }
  return { gates, done };
}

async function run(request) {
  const problems = validateRegistry(DISPATCH_JOBS);
  if (problems.length) {
    return NextResponse.json({ ok: false, error: problems.join('; ') }, { status: 500 });
  }
  const now = new Date();
  const only = new URL(request.url).searchParams.get('only');
  const candidates = only
    ? DISPATCH_JOBS.filter((j) => j.id === only)
    : dueJobs(DISPATCH_JOBS, now, process.env);
  if (only && !candidates.length) {
    return NextResponse.json({ ok: false, error: `unknown job ${only}` }, { status: 400 });
  }
  const minute = now.toISOString().slice(0, 16);
  /* Gates apply to manual ?only= runs too. */
  const { run: jobs, held } = applyGates(candidates, await readGates(candidates));
  if (!jobs.length) return NextResponse.json({ ok: true, minute, dispatched: 0, held });
  const results = await dispatchDue(jobs, {
    origin: originOf(request),
    secret: process.env.CRON_SECRET,
    fetchImpl: fetch,
    ackMs: 6000,
    maxParallel: 8,
  });
  const s = summarize(results);
  return NextResponse.json({
    ok: s.errors.length === 0,
    minute,
    rowsRead: s.dispatched,
    rowsWritten: (s.completed || 0) + (s.started || 0),
    ...s,
    held,
    results,
  });
}

export const GET = cronRoute('dispatch', run, { ttlSeconds: 55 });
