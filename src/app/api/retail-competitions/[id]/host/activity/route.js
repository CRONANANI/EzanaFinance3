/** GET ?kind=trades|rejected&page=&symbol=   one page of trading activity. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { listActivity } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, user, { params }) => {
    const q = Object.fromEntries(new URL(request.url).searchParams);
    return send(await listActivity(getAdminClient(), user, params?.id, q));
  },
  { requireAuth: true },
);
