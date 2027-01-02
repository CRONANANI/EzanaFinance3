/** GET ?q=   stocks and ETFs by name or ticker, for the trade ticket (participants only). */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { searchForPlayer } from '@/lib/competitions/retail/service-trading';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, user, { params }) => {
    const q = Object.fromEntries(new URL(request.url).searchParams);
    return send(await searchForPlayer(getAdminClient(), user, params?.id, q.q));
  },
  { requireAuth: true },
);
