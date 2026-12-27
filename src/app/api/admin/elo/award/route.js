import { NextResponse } from 'next/server';
import { awardELO } from '@/lib/elo';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST /api/admin/elo/award
 *
 *
 * Body:
 * {
 *   "userId": "uuid",
 *   "delta": 50,
 *   "reason": "Manual correction for course X",
 *   "category": "admin",
 *   "metadata": { "note": "..." }
 * }
 */
export const POST = withAdmin('elo.award', async (request, { audit }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { userId, delta, reason, category, metadata = {} } = body;
  audit.target(userId, { delta });

  if (!userId) {
    return NextResponse.json({ error: 'userId required' }, { status: 400 });
  }
  if (!Number.isFinite(delta) || delta === 0) {
    return NextResponse.json({ error: 'delta must be nonzero finite number' }, { status: 400 });
  }
  if (!reason) {
    return NextResponse.json({ error: 'reason required' }, { status: 400 });
  }
  if (!category) {
    return NextResponse.json({ error: 'category required' }, { status: 400 });
  }

  const result = await awardELO(userId, delta, reason, category, metadata);
  if (!result) {
    return NextResponse.json({ error: 'awardELO failed (see server logs)' }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    userId,
    oldRating: result.oldRating,
    newRating: result.newRating,
    oldTier: result.oldTier,
    newTier: result.newTier,
  });
});
