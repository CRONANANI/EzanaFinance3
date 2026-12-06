/** GET /api/retail-competitions/by-slug/:slug  the game page (anyone with the link; drafts for hosts only). */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { getGameBySlug } from '@/lib/competitions/retail/service-games';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, _user, { params }) => {
    const user = await getAuthUser(request).catch(() => null);
    return send(await getGameBySlug(getAdminClient(), user, params?.slug));
  },
  { requireAuth: false },
);
