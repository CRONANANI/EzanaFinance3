/**
 * Who may do what in hosted competitions. Server only.
 *
 * A host is an active partner (the one partner check, isActivePartner) whose
 * partners row has can_host_competitions = true. Nothing here reads
 * user_metadata or request bodies for authority, and nothing uses the admin
 * lock secret or global admin rights.
 *
 * Every function takes the service-role client and scopes each query to the
 * caller it was given.
 */
import { isActivePartner } from '@/lib/partner-access';

export const MISSING_SCHEMA = new Set(['42P01', '42703', 'PGRST204', 'PGRST205', 'PGRST202', '42883']);

export function isMissingSchema(error) {
  return Boolean(error && (MISSING_SCHEMA.has(error.code) || /does not exist|schema cache/i.test(error.message || '')));
}

export const NOT_ENABLED = Object.freeze({
  status: 503,
  body: { error: 'Competitions are not switched on yet. Run the hosted competitions migration first.', code: 'not_enabled' },
});

/** { isPartner, canHost, enabled } for a signed-in user. */
export async function hostStanding(db, user) {
  if (!user?.id) return { isPartner: false, canHost: false, enabled: true };
  const isPartner = await isActivePartner(db, user);
  if (!isPartner) return { isPartner: false, canHost: false, enabled: true };
  const { data, error } = await db
    .from('partners')
    .select('can_host_competitions, status, display_name')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return { isPartner: true, canHost: false, enabled: false };
    throw new Error(`partners lookup: ${error.message}`);
  }
  return {
    isPartner: true,
    canHost: Boolean(data?.can_host_competitions) && data?.status === 'active',
    enabled: true,
    displayName: data?.display_name || null,
  };
}

/** Is `userId` the owner or a co-host of `game`? */
export async function isGameHost(db, game, userId) {
  if (!game || !userId) return false;
  if (game.host_user_id === userId) return true;
  const { data } = await db
    .from('hosted_competition_cohosts')
    .select('user_id')
    .eq('competition_id', game.id)
    .eq('user_id', userId)
    .maybeSingle();
  return Boolean(data);
}

/**
 * Load a game the caller hosts (owner or co-host) and who still holds hosting
 * rights. Returns { game } or { status, body } to send back.
 */
export async function requireHostedGame(db, user, id) {
  if (!user?.id) return { status: 401, body: { error: 'Sign in to manage this game.' } };
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return { status: 404, body: { error: 'Game not found.' } };
  const { data: game, error } = await db.from('hosted_competitions').select('*').eq('id', id).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`game lookup: ${error.message}`);
  }
  if (!game || !(await isGameHost(db, game, user.id))) return { status: 404, body: { error: 'Game not found.' } };
  const standing = await hostStanding(db, user);
  if (!standing.canHost) {
    return { status: 403, body: { error: 'Your partner account does not have hosting turned on.' } };
  }
  return { game };
}
