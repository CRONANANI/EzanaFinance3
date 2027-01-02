/**
 * GET    ?page=&kind=&status=&q=   one page of invitations
 * POST   { label?, maxUses?, expiresInDays?, autoApprove? }   a link, its address shown once
 * PATCH  { inviteId, action: 'replace' | 'resend' }
 * DELETE ?inviteId=   revoke
 */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import {
  createGameInvite,
  listInvites,
  replaceGameInvite,
  resendInvitation,
  revokeGameInvite,
} from '@/lib/competitions/retail/service-invites';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, user, { params }) => {
    const q = Object.fromEntries(new URL(request.url).searchParams);
    return send(await listInvites(getAdminClient(), user, params?.id, q));
  },
  { requireAuth: true },
);

export const POST = withApiGuard(
  async (request, user, { params }) =>
    send(await createGameInvite(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);

export const PATCH = withApiGuard(
  async (request, user, { params }) => {
    const { inviteId, action } = await readJson(request);
    if (!/^[0-9a-f-]{36}$/i.test(String(inviteId || '')))
      return send({ status: 404, body: { error: 'Invitation not found.' } });
    const run = { replace: replaceGameInvite, resend: resendInvitation }[action];
    if (!run) return send({ status: 400, body: { error: 'Unknown action.' } });
    return send(await run(getAdminClient(), user, params?.id, inviteId));
  },
  { requireAuth: true, strict: true },
);

export const DELETE = withApiGuard(
  async (request, user, { params }) => {
    const inviteId = new URL(request.url).searchParams.get('inviteId') || '';
    if (!/^[0-9a-f-]{36}$/i.test(inviteId))
      return send({ status: 404, body: { error: 'Invitation not found.' } });
    return send(await revokeGameInvite(getAdminClient(), user, params?.id, inviteId));
  },
  { requireAuth: true, strict: true },
);
