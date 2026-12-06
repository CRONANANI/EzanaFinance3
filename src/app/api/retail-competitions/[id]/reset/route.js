/** POST /api/retail-competitions/:id/reset  reset the player's portfolio, when the game allows it. */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { resetPortfolio } from '@/lib/competitions/retail/service-trading';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(async (_request, user, { params }) => send(await resetPortfolio(getAdminClient(), user, params?.id)), {
  requireAuth: true,
  strict: true,
});
