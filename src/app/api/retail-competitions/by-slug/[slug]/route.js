/**
 * GET  /api/retail-competitions/by-slug/:slug   the competition page, as this visitor may see it
 * POST { event: 'landing_view' | 'registration_started' }   one more in the day's count; nothing about the visitor
 */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { inviteFromRequest } from '@/lib/competitions/retail/invite-cookie';
import { getGameBySlug } from '@/lib/competitions/retail/service-games';
import { recordVisit } from '@/lib/competitions/retail/service-entry';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, _user, { params }) => {
    const user = await getAuthUser(request).catch(() => null);
    return send(
      await getGameBySlug(getAdminClient(), user, params?.slug, {
        inviteToken: inviteFromRequest(request, params?.slug),
      }),
    );
  },
  { requireAuth: false },
);

export const POST = withApiGuard(
  async (request, _user, { params }) => {
    const { event } = await readJson(request);
    return send(
      await recordVisit(
        getAdminClient(),
        params?.slug,
        event,
        inviteFromRequest(request, params?.slug),
      ),
    );
  },
  { requireAuth: false },
);
