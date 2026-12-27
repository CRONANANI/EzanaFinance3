import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { reconcileLearningElo, getUserEloState } from '@/lib/elo';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST /api/admin/elo/reconcile
 * Body: { email?: string, userId?: string }
 */
export const POST = withAdmin('elo.reconcile', async (request, { audit }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { email, userId } = body || {};
  const supabase = getAdminClient();

  let targetId = userId;
  if (!targetId && email) {
    const normalized = String(email).trim().toLowerCase();
    const { data: prof } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', normalized)
      .maybeSingle();
    targetId = prof?.id;
  }
  if (!targetId) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  audit.target(targetId);
  const before = await getUserEloState(targetId, 1);
  const result = await reconcileLearningElo(targetId);
  const after = await getUserEloState(targetId, 1);

  return NextResponse.json({
    userId: targetId,
    credited: result.credited,
    totalDelta: result.totalDelta,
    ratingBefore: before?.elo?.current_rating ?? 0,
    ratingAfter: after?.elo?.current_rating ?? 0,
  });
});
