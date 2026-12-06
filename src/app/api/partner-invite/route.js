/**
 * GET  /api/partner-invite?token=   what the redemption page may show (name, email) for a live invite
 * POST /api/partner-invite          { token, password, ageConfirmed, termsAccepted }
 * Both rate-limited per IP. A wrong, used or expired link always gets the
 * same generic answer.
 */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { send } from '@/lib/competitions/retail/http';
import { previewPartnerInvite, redeemPartnerInvite } from '@/lib/competitions/retail/partner-invites';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const rl = await checkRateLimit(`partner-invite:get:${getClientIp(request)}`, { limit: 20 });
  if (!rl.success) return rateLimitResponse(rl);
  const token = new URL(request.url).searchParams.get('token') || '';
  return send(await previewPartnerInvite(getAdminClient(), token));
}

export async function POST(request) {
  const rl = await checkRateLimit(`partner-invite:post:${getClientIp(request)}`, { limit: 10 });
  if (!rl.success) return rateLimitResponse(rl);
  const body = await request.json().catch(() => ({}));
  const user = await getAuthUser(request).catch(() => null);
  try {
    return send(await redeemPartnerInvite(getAdminClient(), body, user));
  } catch (err) {
    console.error('[partner-invite] redeem error:', err?.message || err);
    return send({ status: 500, body: { ok: false, error: 'Could not finish setting up the account. Open the link again to retry.' } });
  }
}
