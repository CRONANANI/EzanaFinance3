/** GET /api/retail-competitions/mine  the caller's hosted games and hosting standing (partners). */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { listHostGames } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(async (_request, user) => send(await listHostGames(getAdminClient(), user)), {
  requireAuth: true,
});
