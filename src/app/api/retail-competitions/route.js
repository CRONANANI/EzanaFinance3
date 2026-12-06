/**
 * GET  /api/retail-competitions          public game directory (no account needed)
 * POST /api/retail-competitions          create a draft game (partners with hosting on)
 */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { createGame, listPublicGames } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(async () => send(await listPublicGames(getAdminClient())), { requireAuth: false });

export const POST = withApiGuard(
  async (request, user) => send(await createGame(getAdminClient(), user, await readJson(request))),
  { requireAuth: true, strict: true },
);
