/** POST /api/retail-competitions/:id/status  { action: 'publish' | 'cancel' | 'end' | 'archive' | 'unarchive' } (hosts). */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { changeGameStatus } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) => {
    const body = await readJson(request);
    return send(
      await changeGameStatus(getAdminClient(), user, params?.id, String(body.action || '')),
    );
  },
  { requireAuth: true, strict: true },
);
