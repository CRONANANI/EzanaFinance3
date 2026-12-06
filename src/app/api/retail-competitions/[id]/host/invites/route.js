/**
 * POST   /api/retail-competitions/:id/host/invites   { label?, maxUses?, expiresInDays?, autoApprove? }  -> url shown once
 * DELETE /api/retail-competitions/:id/host/invites?inviteId=   revoke
 */
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { createGameInvite, revokeGameInvite } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) => send(await createGameInvite(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);

export const DELETE = withApiGuard(
  async (request, user, { params }) => {
    const inviteId = new URL(request.url).searchParams.get('inviteId') || '';
    return send(await revokeGameInvite(getAdminClient(), user, params?.id, inviteId));
  },
  { requireAuth: true, strict: true },
);
