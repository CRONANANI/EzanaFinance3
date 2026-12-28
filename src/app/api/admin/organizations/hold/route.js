/**
 * POST { organizationId, hold, reason }: put a council's records on legal hold, or end the hold.
 * While it holds, the database refuses to delete the council, open or archived, whoever asks. Opening
 * or archiving the council does not touch it. Each decision stays on record (docs/security/COUNCIL_RETENTION.md).
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withAdmin } from '@/lib/admin/guard';
import { notMigrated } from '@/lib/sonar/saved';
import { isValidUuid } from '@/lib/uuid';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const bad = (error, status = 400) => NextResponse.json({ ok: false, error }, { status });

export const POST = withAdmin('organizations.hold', async (request, { user, audit }) => {
  const body = await request.json().catch(() => ({}));
  const id = body?.organizationId;
  const hold = body?.hold;
  const reason = String(body?.reason || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!isValidUuid(id) || typeof hold !== 'boolean') return bad('Choose an organization.');
  audit.target(id, { organizationId: id, change: hold ? 'legal_hold' : 'legal_hold_ended' });
  if (reason.length < 5 || reason.length > 300) return bad('Give a reason of 5 to 300 characters.');
  const { data, error } = await getAdminClient().rpc('set_council_hold', {
    p_org: id,
    p_hold: hold,
    p_by: user.id,
    p_reason: reason,
  });
  if (error) {
    audit.reason(notMigrated(error) ? 'not_ready' : 'refused');
    return notMigrated(error)
      ? bad('Legal holds are not available until the database change for them has run.', 503)
      : bad('Nothing was changed. Try again.', 500);
  }
  if (data !== true) return bad('That organization was not found.', 404);
  return NextResponse.json({ ok: true });
});
