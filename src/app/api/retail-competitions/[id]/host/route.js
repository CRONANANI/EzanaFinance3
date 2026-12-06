/** GET /api/retail-competitions/:id/host  the host console (host or co-host with hosting on). */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { getHostConsole } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(async (_request, user, { params }) => send(await getHostConsole(getAdminClient(), user, params?.id)), {
  requireAuth: true,
});
