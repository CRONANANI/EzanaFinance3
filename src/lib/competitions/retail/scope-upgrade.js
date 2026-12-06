/**
 * Lift the competition-only scope from an account when its owner gets full
 * access (approved from the waitlist). Server only, service-role client.
 * Returns true when an account was upgraded.
 */
import { findAuthUserIdByEmail } from '@/lib/partner-admin';

export async function upgradeCompetitionAccount(db, email) {
  const { id } = await findAuthUserIdByEmail(db, email);
  if (!id) return false;
  const { data } = await db.auth.admin.getUserById(id);
  const meta = data?.user?.app_metadata || {};
  if (meta.access_scope !== 'competition') return false;
  const { access_scope: _s, competition_slug: _c, ...rest } = meta;
  const { error } = await db.auth.admin.updateUserById(id, { app_metadata: rest });
  if (error) throw new Error(`scope upgrade: ${error.message}`);
  return true;
}
