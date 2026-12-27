/**
 * GET /api/admin/audit?type=&actor=&target=&before=&limit=
 * The security log, newest first, 50 at a time (100 at most). Capability audit.read. Reading it
 * is itself recorded. It can be read here and changed nowhere.
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withAdmin } from '@/lib/admin/guard';
import { isValidUuid } from '@/lib/uuid';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const TYPES = {
  admin: ['admin_denied', 'admin_started', 'admin_read', 'admin_action', 'admin_failed'],
  context: ['app_context_denied'],
  account: ['account_locked', 'account_unlocked'],
};

export const GET = withAdmin('audit.list', async (request, { audit }) => {
  const q = new URL(request.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(q.get('limit')) || 50));
  const types = TYPES[q.get('type')] || Object.values(TYPES).flat();
  let query = getAdminClient()
    .from('security_audit_log')
    .select('id, event_type, severity, actor_id, target_id, endpoint, details, created_at')
    .in('event_type', types)
    .order('created_at', { ascending: false })
    .limit(limit + 1);
  if (isValidUuid(q.get('actor'))) query = query.eq('actor_id', q.get('actor'));
  if (isValidUuid(q.get('target'))) query = query.eq('target_id', q.get('target'));
  const before = Date.parse(q.get('before') || '');
  if (Number.isFinite(before)) query = query.lt('created_at', new Date(before).toISOString());
  const { data, error } = await query;
  if (error)
    return NextResponse.json({ ok: false, error: 'Could not load the log.' }, { status: 500 });
  const rows = (data || []).slice(0, limit);
  audit.target(null, { rows: rows.length });
  return NextResponse.json(
    { ok: true, rows, next: data.length > limit ? rows.at(-1).created_at : null },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
});
