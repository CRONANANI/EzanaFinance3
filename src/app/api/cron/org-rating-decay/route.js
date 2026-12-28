import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { applyDecay } from '@/lib/org-rating-engine';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { archivedCouncilIds } from '@/lib/org-trading-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function run(request) {
  let supabase;
  try {
    supabase = getAdminClient();
  } catch {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 503 });
  }

  // Idle gate: only members whose rating has NOT moved in >= 30 days are decay
  // candidates. recompute + a prior decay both bump updated_at, so an active
  // member is skipped and an idle one decays at most ~monthly even though this
  // cron runs daily. The engine's applyDecay still owns the math (floor at
  // DECAY_FLOOR, writes the 'decay' transaction + updates org_member_rating);
  // we never reimplement it here — the cron only decides WHO is eligible.
  const IDLE_DAYS = 30;
  const cutoffIso = new Date(Date.now() - IDLE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data: rows, error } = await supabase
    .from('org_member_rating')
    .select('org_id, member_id, rating, updated_at')
    .lt('updated_at', cutoffIso);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  /* An archived council gets back exactly what it had. */
  const closed = await archivedCouncilIds(supabase);
  const orgIds = new Set();
  let membersDecayed = 0;
  let membersScanned = 0;
  let totalDelta = 0;
  const errors = [];

  for (const r of rows || []) {
    if (closed.has(r.org_id)) continue;
    orgIds.add(r.org_id);
    membersScanned += 1;
    try {
      // applyDecay operates per-member (db, orgId, memberId, currentRating).
      // eslint-disable-next-line no-await-in-loop
      const delta = await applyDecay(supabase, r.org_id, r.member_id, Number(r.rating));
      if (delta !== 0) {
        membersDecayed += 1;
        totalDelta += delta;
      }
    } catch (e) {
      errors.push({
        orgId: r.org_id,
        memberId: r.member_id,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return NextResponse.json({
    success: true,
    orgsProcessed: orgIds.size,
    membersScanned,
    membersDecayed,
    totalDelta,
    errors: errors.slice(0, 10),
  });
}

export const GET = cronRoute('org-rating-decay', run, { ttlSeconds: 360 });
export const POST = cronRoute('org-rating-decay', run, { ttlSeconds: 360 });
