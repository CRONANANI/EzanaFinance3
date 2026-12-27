/**
 * Who is an administrator, and of what. SERVER ONLY. The only place that decides it.
 *
 * The authority is the `admin_users` table: one row per immutable user id, written only by the
 * service role, with a role and a status. It takes over the moment it holds a Super Admin, and
 * from then on nothing else counts: not the email list, not `app_metadata.role`.
 *
 * Until then (the table is missing, or has no Super Admin yet) the list from before Dec 2026
 * still decides, so the owner cannot be locked out by the change. The two never add up.
 * A failed read is neither: it answers 'unavailable' and access is refused.
 *
 * Never consulted: user_metadata, profile flags, the browser, the active application context,
 * the plan, partner status or council membership.
 */
import { getAdminClient } from '@/lib/supabase';
import { ROLES, capabilitiesFor } from './capabilities';

const NOT_MIGRATED = ['42P01', 'PGRST205', 'PGRST204'];
const NONE = { source: 'database', role: null, capabilities: new Set() };

/** Before the table: a confirmed address on ADMIN_EMAILS. */
export function onLegacyList(user, env = process.env) {
  const email = String(user?.email || '').toLowerCase();
  if (!email || !(user.email_confirmed_at || user.confirmed_at)) return false;
  return String(env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email);
}

const legacyIdentity = (user) => ({
  source: 'legacy',
  role: null,
  listed: onLegacyList(user),
  appRole: user?.app_metadata?.role === 'admin',
  capabilities: new Set(),
});

/**
 * @param {{ id: string } | null} user the verified auth user, never a profile row
 * @returns {Promise<{ source: 'database'|'legacy'|'unavailable', role: string|null,
 *   capabilities: Set<string>, listed?: boolean, appRole?: boolean }>}
 */
export async function adminIdentity(user, client = null) {
  if (!user?.id) return NONE;
  try {
    const db = client || getAdminClient();
    const [own, authority] = await Promise.all([
      db
        .from('admin_users')
        .select('role, status, extra_capabilities')
        .eq('user_id', user.id)
        .maybeSingle(),
      db.from('admin_users').select('user_id').eq('role', 'super_admin').limit(1),
    ]);
    const error = authority.error || own.error;
    if (error) {
      if (NOT_MIGRATED.includes(error.code)) return legacyIdentity(user);
      console.error('[admin] identity read failed', error.code || error.message);
      return { ...NONE, source: 'unavailable' };
    }
    if (!authority.data?.length) return legacyIdentity(user);
    const row = own.data;
    if (!row || row.status !== 'active') return NONE;
    return {
      source: 'database',
      role: row.role,
      capabilities: capabilitiesFor(row.role, row.extra_capabilities),
    };
  } catch (e) {
    console.error('[admin] identity read failed', e?.message);
    return { ...NONE, source: 'unavailable' };
  }
}

/**
 * Whether this identity may do something.
 * `legacyRole` matters only before the table takes over: some tools also accepted
 * `app_metadata.role = 'admin'` and keep doing so until then, so nobody gains or loses access
 * by accident. Managing roles is never possible before the table exists.
 */
export function can(identity, capability, { legacyRole = false } = {}) {
  if (identity?.source === 'database') return identity.capabilities.has(capability);
  if (identity?.source !== 'legacy' || capability === 'roles.manage') return false;
  return identity.listed || (legacyRole && identity.appRole);
}

/* Entitlement checks run on ordinary requests, so their answer is kept briefly per person. The
   admin tools never use this: they read the table on every request. */
const KEEP_MS = 20_000;
const kept = new Map();

/** For ordinary pages and APIs: a testing or preview capability. Refuses when unsure. */
export async function hasCapability(user, capability, { legacyRole = false } = {}) {
  if (!user?.id) return false;
  const now = Date.now();
  let entry = kept.get(user.id);
  if (!entry || entry.until < now || entry.email !== user.email) {
    if (kept.size > 2000) kept.clear();
    entry = { until: now + KEEP_MS, email: user.email, identity: adminIdentity(user) };
    kept.set(user.id, entry);
  }
  const identity = await entry.identity;
  if (identity.source === 'unavailable') kept.delete(user.id);
  return can(identity, capability, { legacyRole });
}

/** Forget the short-lived answers of this instance (a role changed, or a test). */
export const forgetCapabilities = (userId) => (userId ? kept.delete(userId) : kept.clear());

/**
 * Whether an administrator may lock or correct another account. Never their own, and never an
 * administrator of the same or a higher role; a Super Admin may act on anyone else.
 */
export async function mayActOnAccount({ user, identity }, targetUser) {
  if (!targetUser?.id || targetUser.id === user?.id) return false;
  const target = await adminIdentity(targetUser);
  if (target.source === 'unavailable') return false;
  if (target.source === 'legacy') return !target.listed;
  if (!target.role || identity.role === 'super_admin') return true;
  return (ROLES[identity.role]?.rank || 0) > ROLES[target.role].rank;
}
