/** DELETE /api/retail-competitions/:id/orders/:orderId  cancel the player's own open order. */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { cancelOrder } from '@/lib/competitions/retail/service-trading';

export const dynamic = 'force-dynamic';

export const DELETE = withApiGuard(
  async (_request, user, { params }) => send(await cancelOrder(getAdminClient(), user, params?.id, params?.orderId)),
  { requireAuth: true, strict: true },
);
