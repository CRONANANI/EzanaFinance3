/** GET /api/retail-competitions/joined   the competitions the caller is in or has asked to join. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { listJoinedGames } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (_request, user) => send(await listJoinedGames(getAdminClient(), user)),
  {
    requireAuth: true,
  },
);
