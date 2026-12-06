/** POST /api/retail-competitions/:id/join  { displayName, acknowledgeRules, password?, invite? } */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { readJson, send } from '@/lib/competitions/retail/http';
import { joinGame } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) => {
    /* Password guesses are limited per player and game. */
    const rl = await checkRateLimit(`retail-competitions:join:${user.id}:${params?.id}`, { limit: 8, window: '15 m' });
    if (!rl.success) return rateLimitResponse(rl);
    return send(await joinGame(getAdminClient(), user, params?.id, await readJson(request)));
  },
  { requireAuth: true, strict: true },
);
