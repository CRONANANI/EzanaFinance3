/**
 * POST /api/retail-competitions/signup
 * Create a competition-only account from a game page. Rate-limited per IP.
 * The account confirms its email with the existing code flow before joining.
 */
import { getAdminClient } from '@/lib/supabase';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { readJson, send } from '@/lib/competitions/retail/http';
import { signupForGame } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const ip = getClientIp(request) || 'unknown';
  const rl = await checkRateLimit(`retail-competitions:signup:${ip}`, { limit: 5, window: '10 m' });
  if (!rl.success) return rateLimitResponse(rl);
  try {
    return send(
      await signupForGame(getAdminClient(), await readJson(request), {
        ip,
        userAgent: request.headers.get('user-agent'),
      }),
    );
  } catch (err) {
    console.error('[retail-competitions/signup]', err?.message || err);
    return send({ status: 500, body: { error: 'Could not create the account. Please try again.' } });
  }
}
