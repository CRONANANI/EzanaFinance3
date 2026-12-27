/**
 * Administrative roles. Super Admin only, always with a recent second step.
 *   GET                                        people with a role, and what each role may do
 *   POST   { userId, role, reason }            give or change a role
 *   DELETE { userId, reason }                  remove a role
 * Works once `admin_users` is the authority (src/lib/admin/identity.js). Nobody changes their own
 * role, and the database refuses to leave the platform without a Super Admin.
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withAdmin } from '@/lib/admin/guard';
import { ROLES, isRole } from '@/lib/admin/capabilities';
import { forgetCapabilities } from '@/lib/admin/identity';
import { isValidUuid } from '@/lib/uuid';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const bad = (error, status = 400) => NextResponse.json({ ok: false, error }, { status });
const LAST_SUPER_ADMIN = 'P0001';

export const GET = withAdmin('roles.list', async () => {
  const { data, error } = await getAdminClient()
    .from('admin_users')
    .select('user_id, role, status, extra_capabilities, granted_by, granted_at, revoked_at')
    .order('granted_at', { ascending: true })
    .limit(200);
  if (error) return bad('Could not load roles.', 500);
  return NextResponse.json(
    {
      ok: true,
      people: data || [],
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
  const { userId } = body;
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
