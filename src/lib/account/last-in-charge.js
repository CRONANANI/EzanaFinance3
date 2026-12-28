import { isOnlySuperAdmin } from '@/lib/admin/identity';

/**
 * Why this account cannot be closed yet, or null. SERVER ONLY.
 * A council keeps an active executive and Ezana keeps a Super Admin, so the last one hands over
 * first. A question that cannot be answered counts as yes.
 */
export async function lastInCharge(admin, userId) {
  const wait = 'Your account could not be checked. Please try again.';
  const { data: mine, error } = await admin
    .from('org_members')
    .select('id, org_id')
    .eq('user_id', userId)
    .eq('role', 'executive')
    .eq('is_active', true);
  if (error) return wait;
  for (const m of mine || []) {
    const { count, error: e } = await admin
      .from('org_members')
      .select('id', { count: 'exact', head: true })
      .eq('org_id', m.org_id)
      .eq('role', 'executive')
      .eq('is_active', true)
      .neq('id', m.id);
    if (e) return wait;
    if (!count)
      return 'You are the only executive of your council. Make someone else an executive first.';
  }
  const only = await isOnlySuperAdmin(userId, admin);
  if (only === null) return wait;
  if (only) return 'You are the only Super Admin of Ezana. Give someone else the role first.';
  return null;
}
