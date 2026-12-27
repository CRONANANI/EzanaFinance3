/**
 * POST /api/admin/partner-applications/:id  { action: 'approve' | 'reject', note? }
 * Capability partners.manage. Approve creates the partner (find or invite the auth user,
 * partners row active, profiles.is_partner, app_metadata.partner_role) and
 * emails the applicant; reject records the decision and emails them.
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { resend } from '@/lib/services/resend';
import { logger } from '@/lib/logger';
import { reviewPartnerApplication } from '@/lib/partner-application';
import { grantPartnerAccess, findOrInviteAuthUser } from '@/lib/partner-admin';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const POST = withAdmin('partners.review', async (request, { user, params, audit }) => {
  const id = params?.id;
  if (!id || !UUID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid application id' }, { status: 400 });
  }
  const body = await request.json().catch(() => ({}));
  audit.target(id, { decision: body?.action });

  const { status, body: out } = await reviewPartnerApplication({
    db: getAdminClient(),
    resend,
    logger,
    partnerAdmin: { grantPartnerAccess, findOrInviteAuthUser },
    applicationId: id,
    action: body?.action,
    note: typeof body?.note === 'string' ? body.note : '',
    reviewerId: user?.id || null,
  });
  if (status === 200) {
    logger.info('Partner application reviewed', {
      applicationId: id,
      decision: out.status,
      reviewerId: user?.id,
    });
  }
  return NextResponse.json(out, { status });
});
