/** POST   a new draft with the same settings. No people, trades or links are copied. */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { duplicateGame } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (_request, user, { params }) =>
    send(await duplicateGame(getAdminClient(), user, params?.id)),
  { requireAuth: true, strict: true },
);
