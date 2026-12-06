/**
 * Admin only (ADMIN_EMAILS / app_metadata admin, via requireWaitlistAdmin).
 * GET    /api/admin/partner-invites               list
 * POST   /api/admin/partner-invites               { email, fullName, note?, canHost?, partnerType?, sendEmail? } -> url once
 * DELETE /api/admin/partner-invites?id=           revoke an unused invite
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { requireWaitlistAdmin } from '@/lib/waitlist/admin';
import { sanitizeUUID } from '@/lib/sanitize';
import { createPartnerInvite, listPartnerInvites, revokePartnerInvite } from '@/lib/competitions/retail/partner-invites';
import { send } from '@/lib/competitions/retail/http';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { denied } = await requireWaitlistAdmin(request);
  if (denied) return denied;
  return send(await listPartnerInvites(getAdminClient()));
}

export async function POST(request) {
  const { user, denied } = await requireWaitlistAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => ({}));
  try {
    return send(await createPartnerInvite(getAdminClient(), user, body));
  } catch (err) {
    console.error('[admin/partner-invites]', err?.message || err);
    return NextResponse.json({ ok: false, error: 'Could not create the invite.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  const { denied } = await requireWaitlistAdmin(request);
  if (denied) return denied;
  const id = sanitizeUUID(new URL(request.url).searchParams.get('id'));
  if (!id) return NextResponse.json({ ok: false, error: 'Invalid id.' }, { status: 400 });
  return send(await revokePartnerInvite(getAdminClient(), id));
}
