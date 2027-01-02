/** POST   publish the final results now (owner). */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { publishResults } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (_request, user, { params }) =>
    send(await publishResults(getAdminClient(), user, params?.id)),
  { requireAuth: true, strict: true },
);
