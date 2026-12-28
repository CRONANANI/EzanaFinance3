/**
 * GET /api/admin/audit?category=&severity=&outcome=&context=&actor=&target=&organization=
 *                     &from=YYYY-MM-DD&to=YYYY-MM-DD&before=<time>&limit=
 * The security log, newest first, 50 at a time (100 at most). Capability audit.read. Reading it
 * is itself recorded. It can be read here and changed nowhere. Filters: src/lib/admin/audit-query.js.
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withAdmin } from '@/lib/admin/guard';
import { accountLabels } from '@/lib/admin/accounts';
import {
  CATEGORIES,
  OUTCOMES,
  SEVERITIES,
  applyFilters,
  shownDetails,
  unfinished,
} from '@/lib/admin/audit-query';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const FINISHED = ['admin_action', 'admin_failed'];

export const GET = withAdmin('audit.list', async (request, { audit }) => {
  const params = new URL(request.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(params.get('limit')) || 50));
  const db = getAdminClient();
  const { data, error } = await applyFilters(
    db
      .from('security_audit_log')
      .select('id, event_type, severity, actor_id, target_id, endpoint, details, created_at'),
    params,
  )
    .order('created_at', { ascending: false })
    .limit(limit + 1);
  if (error)
    return NextResponse.json({ ok: false, error: 'Could not load the log.' }, { status: 500 });
  const page = (data || []).slice(0, limit);

  const started = page
    .filter((r) => r.event_type === 'admin_started')
    .map((r) => r.details?.request_id)
    .filter(Boolean);
  const done = started.length
    ? await db
        .from('security_audit_log')
        .select('details')
        .in('event_type', FINISHED)
        .in('details->>request_id', started)
        .limit(200)
    : { data: [] };
  const open = unfinished(page, new Set((done.data || []).map((r) => r.details?.request_id)));
  const names = await accountLabels(
    db,
    page.flatMap((r) => [r.actor_id, r.target_id]),
  );

  audit.target(null, { rows: page.length });
  return NextResponse.json(
    {
      ok: true,
      rows: page.map((r) => ({
        ...r,
        details: shownDetails(r.details),
        actor: names[r.actor_id] || null,
        target: names[r.target_id] || null,
        unfinished: open.has(r.id),
      })),
      next: data.length > limit ? page.at(-1).created_at : null,
      options: {
        categories: Object.entries(CATEGORIES).map(([value, c]) => ({ value, label: c.label })),
        severities: SEVERITIES,
        outcomes: OUTCOMES,
      },
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
});
