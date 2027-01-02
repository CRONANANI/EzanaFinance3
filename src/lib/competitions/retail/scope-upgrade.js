/**
 * Lift the competition-only scope from an account when its owner gets full
 * access (approved from the waitlist). Server only, service-role client.
 * Returns true when an account was upgraded.
 */
import { findAuthUserIdByEmail } from '@/lib/partner-admin';

/**
 * The account service adds what it is given to what it has. A name left out stays as it was, so a
 * scope is taken away by sending it empty.
 */
export async function liftScope(db, userId) {
  const { error } = await db.auth.admin.updateUserById(userId, {
    app_metadata: { access_scope: null, competition_slug: null },
  });
  if (error) throw new Error(`scope upgrade: ${error.message}`);
}

export async function upgradeCompetitionAccount(db, email) {
  const { id } = await findAuthUserIdByEmail(db, email);
  if (!id) return false;
  const { data } = await db.auth.admin.getUserById(id);
  const meta = data?.user?.app_metadata || {};
  if (meta.access_scope !== 'competition') return false;
  await liftScope(db, id);
  return true;
}
