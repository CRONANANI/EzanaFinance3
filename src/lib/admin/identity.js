/**
 * Who is an administrator, and of what. SERVER ONLY. The only place that decides it.
 *
 * The authority is the `admin_users` table: one row per immutable user id, written only by the
 * service role, with a role and a status.
 *
 * ADMIN_AUTHORITY says so in code. It is the record of the switch made on December 27 2026
 * (SQL 1), and it is deliberately not worked out from the data: if the table is empty, missing or
 * unreadable, nobody is an administrator until it is put right (docs/security/README.md, "If the
 * owner is locked out"). There is no email list, token role or setting to fall back to, and
 * adding one needs a reviewed code change.
 *
 * Never consulted: user_metadata, app_metadata, profile flags, the browser, the active
 * application context, the plan, partner status or council membership.
 */
import { getAdminClient } from '@/lib/supabase';
import { ROLES, capabilitiesFor } from './capabilities';

export const ADMIN_AUTHORITY = 'admin_users';

const NONE = { source: 'database', role: null, capabilities: new Set() };

/**
 * @param {{ id: string } | null} user the verified auth user, never a profile row
 * @returns {Promise<{ source: 'database'|'unavailable', role: string|null,
 *   capabilities: Set<string> }>}
 */
export async function adminIdentity(user, client = null) {
  if (!user?.id) return NONE;
  try {
    const db = client || getAdminClient();
    const { data, error } = await db
      .from(ADMIN_AUTHORITY)
      .select('role, status, extra_capabilities')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw new Error(error.code || error.message);
    if (!data || data.status !== 'active' || !ROLES[data.role]) return NONE;
    return {
      source: 'database',
      role: data.role,
      capabilities: capabilitiesFor(data.role, data.extra_capabilities),
    };
  } catch (e) {
    console.error('[admin] identity read failed', e?.message);
    return { ...NONE, source: 'unavailable' };
  }
}

/** Whether this identity may do something. An unreadable identity may do nothing. */
export const can = (identity, capability) =>
  identity?.source === 'database' && identity.capabilities.has(capability);

/* Entitlement checks run on ordinary requests, so their answer is kept briefly per person. The
   admin tools never use this: they read the table on every request. */
const KEEP_MS = 20_000;
const kept = new Map();

/** For ordinary pages and APIs: a testing or preview capability. Refuses when unsure. */
export async function hasCapability(user, capability) {
  if (!user?.id) return false;
  const now = Date.now();
  let entry = kept.get(user.id);
  if (!entry || entry.until < now) {
    if (kept.size > 2000) kept.clear();
    entry = { until: now + KEEP_MS, identity: adminIdentity(user) };
    kept.set(user.id, entry);
  }
  const identity = await entry.identity;
  if (identity.source === 'unavailable') kept.delete(user.id);
  return can(identity, capability);
}

/** Whether this account is the only Super Admin. Null when it cannot be told. */
export async function isOnlySuperAdmin(userId, client) {
  const { data, error } = await (client || getAdminClient())
    .from(ADMIN_AUTHORITY)
    .select('user_id')
    .eq('role', 'super_admin')
    .eq('status', 'active');
  if (error) return null;
  return data.length === 1 && data[0].user_id === userId;
}

/** Forget the short-lived answers of this instance (a role changed, or a test). */
export const forgetCapabilities = (userId) => (userId ? kept.delete(userId) : kept.clear());

/**
 * Whether an administrator may lock or correct another account. Never their own, and never an
 * administrator of the same or a higher role; a Super Admin may act on anyone else. The database
 * refuses to lock the last usable Super Admin (SQL 8).
 */
export async function mayActOnAccount({ user, identity }, targetUser) {
  if (!targetUser?.id || targetUser.id === user?.id) return false;
  const target = await adminIdentity(targetUser);
  if (target.source === 'unavailable') return false;
  if (!target.role || identity.role === 'super_admin') return true;
  return (ROLES[identity.role]?.rank || 0) > ROLES[target.role].rank;
}
