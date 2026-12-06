/** POST /api/retail-competitions/:id/host/participants  { participantIds | participantId, action: approve|reject|remove, reason? } */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { decideParticipant } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) => send(await decideParticipant(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);
