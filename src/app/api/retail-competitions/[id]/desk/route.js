/** GET /api/retail-competitions/:id/desk  the player's own account, holdings, orders and history. */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { getDesk } from '@/lib/competitions/retail/service-trading';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(async (_request, user, { params }) => send(await getDesk(getAdminClient(), user, params?.id)), {
  requireAuth: true,
});
