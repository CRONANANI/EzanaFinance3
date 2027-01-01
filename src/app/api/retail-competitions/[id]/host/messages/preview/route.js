/** POST { kind, body?, personalMessage?, name? }   the words of an email before it is sent. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { previewMessage } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) =>
    send(await previewMessage(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: false },
);
