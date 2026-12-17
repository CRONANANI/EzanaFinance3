import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { loadEventSectors } from '@/lib/lighthouse/gpr-sectors';

/* How US sectors moved when each labelled geopolitical shock hit, for the
   sector table and event panels on /datasets/geopolitical-risk. Computed
   from the Kenneth R. French Data Library's daily industry returns and
   cached for a day in the function and at the edge. */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

export async function GET(req) {
  const rl = await checkRateLimit(`gpr-sectors:${getClientIp(req)}`, { limit: 60, window: '60 s' });
  if (!rl.success) return rateLimitResponse(rl);
  const body = await loadEventSectors();
  if (body.status !== 'ok') return NextResponse.json(body, { status: 503 });
  return NextResponse.json(body, {
    headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' },
  });
}
