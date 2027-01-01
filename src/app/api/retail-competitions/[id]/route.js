/**
 * GET   /api/retail-competitions/:id   the host's view of a game (host or co-host with hosting on)
 * PATCH /api/retail-competitions/:id   edit (rules lock once trading starts; every change is logged)
 */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { requireHostedGame } from '@/lib/competitions/retail/access';
import { countsOf, hostGameView, updateGame } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (_request, user, { params }) => {
    const got = await requireHostedGame(getAdminClient(), user, params?.id);
    if (!got.game) return send(got);
    const counts = (await countsOf(getAdminClient(), [got.game.id]))[got.game.id];
    return send({
      status: 200,
      body: { game: { ...hostGameView(got.game), players: counts?.approved || 0 } },
    });
  },
  { requireAuth: true },
);

export const PATCH = withApiGuard(
  async (request, user, { params }) =>
    send(await updateGame(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);
