/** POST { findingId, note, actioned? }   the host looked at an integrity finding. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { reviewFinding } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) =>
    send(await reviewFinding(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);
