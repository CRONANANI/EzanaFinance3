/**
 * GET /api/retail-competitions/:id/desk  the player's own account, holdings, orders and history.
 * Opening it also re-checks the competition's resting orders, at most once every five minutes.
 */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { tickGame } from '@/lib/competitions/retail/cron';
import { getDesk } from '@/lib/competitions/retail/service-trading';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export const GET = withApiGuard(
  async (_request, user, { params }) => {
    const db = getAdminClient();
    const desk = await getDesk(db, user, params?.id);
    if (desk.status !== 200) return send(desk);
    const done = await tickGame(db, params.id);
    return send(done?.filled || done?.rejected ? await getDesk(db, user, params.id) : desk);
  },
  { requireAuth: true },
);
