/**
 * Administrative roles. Super Admin only, always with a recent second step.
 *   GET                                        people with a role, what each role may do, the
 *                                              history of changes and what needs attention
 *   POST   { userId | email, role, reason }    give or change a role
 *   DELETE { userId, reason }                  remove a role
 * Nobody changes their own role, and the database refuses to leave the platform without a Super
 * Admin. A role is never set through a profile: this is the only place.
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withAdmin } from '@/lib/admin/guard';
import { CAPABILITIES, ROLES, isRole } from '@/lib/admin/capabilities';
import { accountLabels, describeAccount, findAccountByEmail } from '@/lib/admin/accounts';
import { forgetCapabilities } from '@/lib/admin/identity';
import { isValidUuid } from '@/lib/uuid';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const bad = (error, status = 400) => NextResponse.json({ ok: false, error }, { status });
const LAST_SUPER_ADMIN = 'P0001';
const LONG_AWAY = 90 * 864e5;

/** What an owner should look at for someone who holds a role. */
const attention = (a) =>
  [
    a.secondStep === false && 'no_second_step',
    a.locked && 'locked',
    !a.confirmed && 'address_not_confirmed',
    !(Date.now() - Date.parse(a.lastSignIn) < LONG_AWAY) && 'not_seen_90_days',
  ].filter(Boolean);

export const GET = withAdmin('roles.list', async (request, { user }) => {
  const db = getAdminClient();
  const { data, error } = await db
    .from('admin_users')
    .select('user_id, role, status, extra_capabilities, granted_by, granted_at, revoked_at, reason')
    .order('granted_at', { ascending: true })
    .limit(200);
  if (error) return bad('Could not load roles.', 500);
  const rows = data || [];
  const [about, history] = await Promise.all([
    Promise.all(rows.map((r) => describeAccount(db, r.user_id).catch(() => null))),
    db
      .from('security_audit_log')
      .select('id, actor_id, target_id, details, created_at')
      .eq('event_type', 'admin_action')
      .in('details->>operation', ['roles.set', 'roles.revoke'])
      .order('created_at', { ascending: false })
      .limit(50),
  ]);
  const names = await accountLabels(db, [
    ...rows.map((r) => r.granted_by),
    ...(history.data || []).flatMap((h) => [h.actor_id, h.target_id]),
  ]);
  const people = rows.map((r, i) => ({
    ...r,
    ...(about[i] || { unread: true }),
    granted_by_name: names[r.granted_by] || null,
    self: r.user_id === user.id,
    attention: r.status === 'active' && about[i] ? attention(about[i]) : [],
  }));
  return NextResponse.json(
    {
      ok: true,
      people,
      history: (history.data || []).map((h) => ({
        id: h.id,
        at: h.created_at,
        by: names[h.actor_id] || null,
        who: names[h.target_id] || people.find((p) => p.user_id === h.target_id)?.email || null,
        change: h.details?.operation === 'roles.revoke' ? 'removed' : h.details?.new_role || 'set',
      })),
      capabilities: CAPABILITIES,
      roles: Object.entries(ROLES).map(([id, r]) => ({
        id,
        label: r.label,
        capabilities: r.capabilities,
      })),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
});

/** The account and reason of a change, or a refusal. */
async function change(request, user, audit) {
  const body = await request.json().catch(() => ({}));
  let { userId } = body;
  if (!userId && typeof body.email === 'string') {
    const found = await findAccountByEmail(getAdminClient(), body.email).catch(() => undefined);
    if (found === undefined) return { refused: bad('Accounts could not be searched.', 503) };
    if (!found) return { refused: bad('No account has that address.', 404) };
    if (!found.email_confirmed_at)
      return { refused: bad('That address has not been confirmed yet.', 409) };
    userId = found.id;
  }
  audit.target(userId, { type: 'user' });
  if (!isValidUuid(userId)) return { refused: bad('Pick an account.') };
  if (userId === user.id) {
    audit.reason('own_role');
    return { refused: bad('You cannot change your own role.', 403) };
  }
  const reason = String(body.reason || '').trim();
  if (reason.length < 5) return { refused: bad('Say why, in a few words.') };
  return { userId, reason: reason.slice(0, 300), body };
}

function saved(error, audit) {
  if (!error) return null;
  if (error.code === LAST_SUPER_ADMIN) {
    audit.reason('last_super_admin');
    return bad('Ezana needs at least one Super Admin.', 409);
  }
  return bad('Could not save the role.', 500);
}

export const POST = withAdmin('roles.set', async (request, { user, audit }) => {
  const c = await change(request, user, audit);
  if (c.refused) return c.refused;
  if (!isRole(c.body.role)) return bad('Unknown role.');
  audit.target(c.userId, { new_role: c.body.role });
  const db = getAdminClient();
  const { data: account } = await db
    .from('profiles')
    .select('id, is_disabled')
    .eq('id', c.userId)
    .maybeSingle();
  if (!account || account.is_disabled) return bad('That account cannot hold a role.', 409);
  const { error } = await db.from('admin_users').upsert(
    {
      user_id: c.userId,
      role: c.body.role,
      status: 'active',
      granted_by: user.id,
      granted_at: new Date().toISOString(),
      revoked_at: null,
      revoked_by: null,
      reason: c.reason,
    },
    { onConflict: 'user_id' },
  );
  const problem = saved(error, audit);
  if (problem) return problem;
  forgetCapabilities(c.userId);
  return NextResponse.json({ ok: true });
});

export const DELETE = withAdmin('roles.revoke', async (request, { user, audit }) => {
  const c = await change(request, user, audit);
  if (c.refused) return c.refused;
  const { data, error } = await getAdminClient()
    .from('admin_users')
    .update({
      status: 'revoked',
      revoked_at: new Date().toISOString(),
      revoked_by: user.id,
      reason: c.reason,
    })
    .eq('user_id', c.userId)
    .eq('status', 'active')
    .select('user_id');
  const problem = saved(error, audit);
  if (problem) return problem;
  if (!data?.length) return bad('That account has no role.', 404);
  forgetCapabilities(c.userId);
  return NextResponse.json({ ok: true });
});
