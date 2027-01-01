/**
 * GET  /api/partner-invite   what the redemption page may show (name, email) for a live invite
 * POST /api/partner-invite   { password, ageConfirmed, termsAccepted }
 * The invitation comes from the cookie its link left (invite-cookie.js).
 * Both rate-limited per IP. Only someone who holds a real link learns why it no longer works.
 */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { send } from '@/lib/competitions/retail/http';
import { PARTNER_INVITE_COOKIE } from '@/lib/competitions/retail/invite-cookie';
import {
  previewPartnerInvite,
  redeemPartnerInvite,
} from '@/lib/competitions/retail/partner-invites';

const tokenOf = (request) => request.cookies.get(PARTNER_INVITE_COOKIE)?.value || '';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const rl = await checkRateLimit(`partner-invite:get:${getClientIp(request)}`, { limit: 20 });
  if (!rl.success) return rateLimitResponse(rl);
  return send(await previewPartnerInvite(getAdminClient(), tokenOf(request)));
}

export async function POST(request) {
  const rl = await checkRateLimit(`partner-invite:post:${getClientIp(request)}`, { limit: 10 });
  if (!rl.success) return rateLimitResponse(rl);
  const body = await request.json().catch(() => ({}));
  const user = await getAuthUser(request).catch(() => null);
  try {
    const done = await redeemPartnerInvite(
      getAdminClient(),
      { ...body, token: tokenOf(request) },
      user,
    );
    const res = send(done);
    if (done.status === 200) res.cookies.delete(PARTNER_INVITE_COOKIE);
    return res;
  } catch (err) {
    console.error('[partner-invite] redeem error:', err?.message || err);
    return send({
      status: 500,
      body: {
        ok: false,
        error: 'Could not finish setting up the account. Open the link again to retry.',
      },
    });
  }
}
