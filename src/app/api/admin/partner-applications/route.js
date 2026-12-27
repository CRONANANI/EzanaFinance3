/**
 * GET /api/admin/partner-applications?status=under_review|pending_documents|pending_verification|approved|rejected|all
 * Capability partners.manage. Applications newest first, each with 10-minute signed URLs for
 * its documents (private `documents` bucket), plus per-status counts.
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { logger } from '@/lib/logger';
import { listPartnerApplications } from '@/lib/partner-application';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';

export const GET = withAdmin('partners.applications', async (request) => {
  const status = new URL(request.url).searchParams.get('status') || 'under_review';
  const result = await listPartnerApplications(getAdminClient(), status);
  if (result.error) {
    logger.error('Admin partner applications list failed', { error: result.error });
    return NextResponse.json({ error: 'Could not load partner applications' }, { status: 500 });
  }
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
});
