/** POST   the participant leaves. The portfolio is kept; the host can restore it. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { leaveGame } from '@/lib/competitions/retail/service-entry';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (_request, user, { params }) => send(await leaveGame(getAdminClient(), user, params?.id)),
  { requireAuth: true, strict: true },
);
