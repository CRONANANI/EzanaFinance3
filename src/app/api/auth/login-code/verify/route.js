import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { getLazyAdminClient } from '@/lib/supabase';
import { LOGIN_OTP_COOKIE, loginOtpCookieOptions, signLoginOtpCookie } from '@/lib/auth/login-otp';
import { checkLoginCode } from '@/lib/auth/login-otp-server';
import { sessionFromRequest } from '../_session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const admin = getLazyAdminClient();

/**
 * POST /api/auth/login-code/verify { code } -> { ok } and the signed session cookie.
 */
export async function POST(request) {
  const rl = await checkRateLimit(`login-code:verify:${getClientIp(request)}`, { limit: 30 });
  if (!rl.success) return rateLimitResponse(rl);

  const { user, sessionId } = await sessionFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  if (!sessionId)
    return NextResponse.json(
      { error: 'Your session could not be read. Sign in again.' },
      { status: 401 },
    );

  const body = await request.json().catch(() => null);
  const result = await checkLoginCode(admin, user.id, body?.code);
  if (!result.ok)
    return NextResponse.json(
      { error: result.error, retry: result.retry ?? false },
      { status: result.status },
    );

  const value = await signLoginOtpCookie({ userId: user.id, sessionId, kind: 'ok' });
  const res = NextResponse.json({ ok: true });
  if (value) res.cookies.set(LOGIN_OTP_COOKIE, value, loginOtpCookieOptions);
  return res;
}
