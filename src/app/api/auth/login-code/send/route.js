import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { getLazyAdminClient } from '@/lib/supabase';
import { resend } from '@/lib/services/resend';
import { LOGIN_OTP_RESEND_SECONDS, maskEmail } from '@/lib/auth/login-otp';
import { issueLoginCode, loginCodeEmail } from '@/lib/auth/login-otp-server';
import { sessionFromRequest } from '../_session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const admin = getLazyAdminClient();
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://ezana.world';

/**
 * POST /api/auth/login-code/send -> { sent, email, resendIn }
 * Emails a fresh six-digit sign-in code to the signed-in account's own address.
 */
export async function POST(request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`login-code:send:${ip}`, { limit: 10 });
  if (!rl.success) return rateLimitResponse(rl);

  const { user } = await sessionFromRequest(request);
  if (!user?.email) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const issued = await issueLoginCode(admin, user.id, { ip });
  if (!issued.ok) return NextResponse.json({ error: issued.error }, { status: issued.status });

  const mail = loginCodeEmail(issued.code, { siteUrl: SITE_URL });
  try {
    // email-category: transactional (always sent: sign-in security code; see src/lib/email/preferences.js)
    const { error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || 'Ezana Finance <noreply@ezana.world>',
      to: user.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
    if (error) throw new Error(error.message || 'send failed');
  } catch (e) {
    console.error('[login-code/send] email failed:', e?.message);
    return NextResponse.json(
      { error: 'We could not send the code. Try again in a moment.' },
      { status: 502 },
    );
  }
  return NextResponse.json({
    sent: true,
    email: maskEmail(user.email),
    resendIn: LOGIN_OTP_RESEND_SECONDS,
  });
}
