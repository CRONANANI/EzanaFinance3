/** GET /api/retail-competitions/:id/quote?symbol=X  a quote for the trade ticket (players of the game). */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { quoteForPlayer } from '@/lib/competitions/retail/service-trading';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, user, { params }) => {
    const symbol = new URL(request.url).searchParams.get('symbol');
    return send(await quoteForPlayer(getAdminClient(), user, params?.id, symbol));
  },
  { requireAuth: true },
);
