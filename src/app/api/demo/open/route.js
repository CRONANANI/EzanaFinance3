/**
 * POST /api/demo/open { token, replace? }: a prospect opens their demo link (src/lib/demo/access.js).
 * Signs this browser in to the demo account. Nothing happens on a GET, so a mail scanner or a link
 * preview cannot open it.
 */
import { NextResponse } from 'next/server';
import { getAdminClient, getUserClient } from '@/lib/supabase';
import { getClientIp } from '@/lib/client-ip';
import { checkRateLimit } from '@/lib/persistent-rate-limit';
import { isCrossSite } from '@/lib/security/same-origin';
import { logSecurityEvent } from '@/lib/security-audit';
import { DEMO_TRY_AGAIN, openDemo } from '@/lib/demo/access';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const send = ({ status, body }) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(request) {
  if (isCrossSite(request)) return send({ status: 403, body: { ok: false, error: 'Forbidden' } });
  const ip = getClientIp(request) || 'unknown';
  const rl = await checkRateLimit(`demo:open:${ip}`, 15, 10 * 60 * 1000, { failClosed: true });
  if (!rl.allowed)
    return send({
      status: 429,
      body: { ok: false, error: 'Too many tries. Wait ten minutes and try again.' },
    });
  const body = await request.json().catch(() => ({}));
  try {
    const session = getUserClient();
    const { data: now } = await session.auth.getUser().catch(() => ({ data: null }));
    const out = await openDemo(getAdminClient(), body?.token, {
      signedIn: now?.user || null,
      replace: body?.replace === true,
    });
    if (!out.key) return send(out);
    const { data, error } = await session.auth.verifyOtp({
      type: 'magiclink',
      token_hash: out.key,
    });
    if (error || data?.user?.id !== out.userId)
      throw new Error(`session: ${error?.message || 'another account'}`);
    await logSecurityEvent('demo_opened', { targetId: out.userId, ip });
    /* A version or council chosen by an earlier account here is signed for that account only. */
    return send(out);
  } catch (e) {
    console.error('[demo/open]', e?.message || e);
    return send(DEMO_TRY_AGAIN);
  }
}
