/**
 * Whether a council is open. Never what is in it: no research, position, vote or member name is
 * read here, and archiving one gives an administrator no way in.
 *   GET                                        each council, its state and how many members it has
 *   POST { organizationId, archived, reason }  archive it, or open it again
 * An archived council is closed to its members at once. Its memberships, roles and records stay as
 * they were, so opening it again gives each person back exactly what they had. Nothing is deleted
 * (docs/security/COUNCIL_RETENTION.md).
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withAdmin } from '@/lib/admin/guard';
import { notMigrated } from '@/lib/sonar/saved';
import { isValidUuid } from '@/lib/uuid';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const bad = (error, status = 400) => NextResponse.json({ ok: false, error }, { status });

export const GET = withAdmin('organizations.list', async () => {
  const db = getAdminClient();
  const [orgs, members, kept] = await Promise.all([
    db.from('organizations').select('id, name, university_name, is_active').order('name'),
    db.from('org_members').select('org_id').eq('is_active', true).limit(20000),
    db.from('council_archives').select('org_id, archived_at, keep_until, legal_hold'),
  ]);
  if (orgs.error || members.error) return bad('Could not load organizations.', 500);
  if (kept.error && !notMigrated(kept.error)) return bad('Could not load organizations.', 500);
  const count = new Map();
  for (const m of members.data || []) count.set(m.org_id, (count.get(m.org_id) || 0) + 1);
  const archive = new Map((kept.data || []).map((a) => [a.org_id, a]));
  return NextResponse.json({
    ok: true,
    ready: !kept.error,
    organizations: (orgs.data || []).map((o) => {
      const a = o.is_active === false ? archive.get(o.id) : null;
      return {
        id: o.id,
        name: o.university_name || o.name || 'Organization',
        archived: o.is_active === false,
        members: count.get(o.id) || 0,
        archivedAt: a?.archived_at || null,
        keepUntil: a?.keep_until || null,
        legalHold: a?.legal_hold === true,
      };
    }),
  });
});

export const POST = withAdmin('organizations.archive', async (request, { user, audit }) => {
  const body = await request.json().catch(() => ({}));
  const id = body?.organizationId;
  const archived = body?.archived;
  const reason = String(body?.reason || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!isValidUuid(id) || typeof archived !== 'boolean') return bad('Choose an organization.');
  audit.target(id, { organizationId: id, change: archived ? 'archived' : 'opened' });
  if (reason.length < 5 || reason.length > 300) return bad('Give a reason of 5 to 300 characters.');
  const { data, error } = await getAdminClient().rpc('set_council_archived', {
    p_org: id,
    p_archived: archived,
    p_by: user.id,
    p_reason: reason,
  });
  if (error) {
    audit.reason(notMigrated(error) ? 'not_ready' : 'refused');
    return notMigrated(error)
      ? bad('Archiving is not available until the database change for it has run.', 503)
      : bad('Nothing was changed. Try again.', 500);
  }
  if (data !== true) return bad('That organization was not found.', 404);
  return NextResponse.json({ ok: true });
});
