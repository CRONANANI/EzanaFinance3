/** GET /api/retail-competitions/:id/leaderboard  standings (players, hosts; anyone for a public game). */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { getLeaderboard } from '@/lib/competitions/retail/service-trading';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, _user, { params }) => {
    const user = await getAuthUser(request).catch(() => null);
    return send(await getLeaderboard(getAdminClient(), user, params?.id));
  },
  { requireAuth: false },
);
