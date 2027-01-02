/**
 * POST /api/retail-competitions/signup
 * Create a competition-only account from a game page. Rate-limited per IP.
 * The account confirms its email with the existing code flow before joining.
 */
import { getAdminClient } from '@/lib/supabase';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { readJson, send } from '@/lib/competitions/retail/http';
import { entryRefusal } from '@/lib/competitions/retail/entry-copy';
import { inviteFromRequest } from '@/lib/competitions/retail/invite-cookie';
import { signupForGame } from '@/lib/competitions/retail/service-entry';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const ip = getClientIp(request) || 'unknown';
  const body = await readJson(request);
  /* A classroom shares one address, so the address may sign many people up. One email may not be tried many times. */
  const email = String(body.email || '')
    .trim()
    .toLowerCase()
    .slice(0, 254);
  const limits = await Promise.all([
    checkRateLimit(`auth:competition-signup:${ip}`, { limit: 60, window: '10 m' }),
    checkRateLimit(`auth:competition-signup-email:${email}`, { limit: 8, window: '10 m' }),
  ]);
  const over = limits.find((l) => !l.success);
  if (over) return rateLimitResponse(over);
  try {
    return send(
      await signupForGame(getAdminClient(), body, {
        ip,
        inviteToken: inviteFromRequest(request, String(body.slug || '')),
        userAgent: request.headers.get('user-agent'),
      }),
    );
  } catch (err) {
    console.error('[retail-competitions/signup]', err?.message || err);
    return send(entryRefusal('unavailable'));
  }
}
