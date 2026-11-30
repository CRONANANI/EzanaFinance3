import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getHeatmapReturns } from '@/lib/research/heatmap-returns';

/**
 * GET /api/market/heatmap-returns (Nov 30, 2026): every period's return for the
 * US Equities heatmap universe, in one answer, so the card's period selector
 * switches without another request. The symbol list is the server's own
 * (lib/research/heatmap-universe.js); the caller cannot widen it. When the
 * provider has no figures the answer says so (503), it is never filled in.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = withApiGuard(async () => {
  const data = await getHeatmapReturns();
  if (!data.ok) {
    return NextResponse.json(
      { error: 'Returns are not available right now.', reason: data.reason },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  return NextResponse.json(data, {
    headers: { 'Cache-Control': 'private, max-age=300' },
  });
});
