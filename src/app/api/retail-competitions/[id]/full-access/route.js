/** POST   a participant asks for the rest of Ezana. Nothing about the competition changes. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { requestFullAccess } from '@/lib/competitions/retail/service-entry';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (_request, user, { params }) =>
    send(await requestFullAccess(getAdminClient(), user, params?.id)),
  { requireAuth: true, strict: true },
);
