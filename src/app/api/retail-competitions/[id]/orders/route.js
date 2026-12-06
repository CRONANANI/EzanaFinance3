/**
 * POST /api/retail-competitions/:id/orders
 * { symbol, side, orderType, quantity | amount, limitPrice?, stopPrice?, clientRequestId, thesisNote? }
 * The server quotes the price; any price the client sends is ignored.
 */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { placeOrder } from '@/lib/competitions/retail/service-trading';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) => send(await placeOrder(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);
