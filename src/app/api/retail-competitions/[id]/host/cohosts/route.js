/** POST /api/retail-competitions/:id/host/cohosts  { email }  owner adds another partner with hosting on. */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { addCohost } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) => send(await addCohost(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);
