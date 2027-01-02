/** GET  one participant's portfolio and trades, for a host of the competition. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { getParticipant } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (_request, user, { params }) => {
    return send(await getParticipant(getAdminClient(), user, params?.id, params?.participantId));
  },
  { requireAuth: true },
);
