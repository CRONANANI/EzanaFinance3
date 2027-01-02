/**
 * POST   { email }   the owner adds another partner with hosting on
 * DELETE ?userId=    the owner removes one, or a co-host steps down
 */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { addCohost, removeCohost } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) =>
    send(await addCohost(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);

export const DELETE = withApiGuard(
  async (request, user, { params }) =>
    send(
      await removeCohost(
        getAdminClient(),
        user,
        params?.id,
        new URL(request.url).searchParams.get('userId') || '',
      ),
    ),
  { requireAuth: true, strict: true },
);
