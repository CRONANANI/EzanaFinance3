/**
 * Capability partners.manage (src/lib/admin).
 * GET    /api/admin/partner-invites               list
 * POST   /api/admin/partner-invites               { email, fullName, note?, canHost?, partnerType?, sendEmail? } -> url once
 * DELETE /api/admin/partner-invites?id=           revoke an unused invite
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { sanitizeUUID } from '@/lib/sanitize';
import {
  createPartnerInvite,
  listPartnerInvites,
  revokePartnerInvite,
} from '@/lib/competitions/retail/partner-invites';
import { send } from '@/lib/competitions/retail/http';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';

export const GET = withAdmin('partners.invites', async () => {
  return send(await listPartnerInvites(getAdminClient()));
});

export const POST = withAdmin('partners.invite', async (request, { user }) => {
  const body = await request.json().catch(() => ({}));
  try {
    return send(await createPartnerInvite(getAdminClient(), user, body));
  } catch (err) {
    console.error('[admin/partner-invites]', err?.message || err);
    return NextResponse.json({ ok: false, error: 'Could not create the invite.' }, { status: 500 });
  }
});

export const DELETE = withAdmin('partners.invite-revoke', async (request, { audit }) => {
  const id = sanitizeUUID(new URL(request.url).searchParams.get('id'));
  audit.target(id);
  if (!id) return NextResponse.json({ ok: false, error: 'Invalid id.' }, { status: 400 });
  return send(await revokePartnerInvite(getAdminClient(), id));
});
