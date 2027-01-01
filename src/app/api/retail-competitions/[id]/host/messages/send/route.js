/** POST   send the next few queued emails of this competition; the console repeats it until none are left. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { sendQueued } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (_request, user, { params }) => send(await sendQueued(getAdminClient(), user, params?.id)),
  { requireAuth: true },
);
