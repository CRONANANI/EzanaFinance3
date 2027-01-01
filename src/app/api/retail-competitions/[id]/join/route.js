/**
 * POST /api/retail-competitions/:id/join  { displayName?, acknowledgeRules?, gamePassword? }
 * The invitation comes from the cookie the link left (invite-cookie.js), never from the page.
 * With an empty body it finishes a registration that was saved.
 */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { readJson, send } from '@/lib/competitions/retail/http';
import { inviteFromRequest } from '@/lib/competitions/retail/invite-cookie';
import { joinGame } from '@/lib/competitions/retail/service-entry';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) => {
    /* Password guesses are limited per player and game. */
    const rl = await checkRateLimit(`retail-competitions:join:${user.id}:${params?.id}`, {
      limit: 12,
      window: '15 m',
    });
    if (!rl.success) return rateLimitResponse(rl);
    const body = await readJson(request);
    return send(
      await joinGame(getAdminClient(), user, params?.id, body, {
        inviteToken: inviteFromRequest(request, String(body.slug || '')),
      }),
    );
  },
  { requireAuth: true, strict: true },
);
