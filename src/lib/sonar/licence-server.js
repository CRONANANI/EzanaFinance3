/**
 * What a council's licences say today (docs/security/sql/10 and 12). SERVER ONLY. Read with the server's
 * client, because members do not read commercial terms. The caller has checked membership.
 *
 * "There is no licence" and "it could not be read" are different answers: the first is a council from before
 * licences, the second refuses what a licence would have to allow (entitlement-scope.js).
 */
import { licenceStatus } from './entitlement-scope';

/* The table was never made, so no council can have a licence. */
const NOT_THERE = new Set(['42P01', 'PGRST205']);

/** @returns {Promise<{ state: string, licence: object|null, until: string|null }|null>} null: no council */
export async function organizationLicence(admin, orgId) {
  if (!orgId) return null;
  if (!admin) return licenceStatus(null);
  try {
    const { data, error } = await admin
      .from('organization_licences')
      .select('org_id, kind, status, datasets, starts_on, ends_on')
      .eq('org_id', orgId)
      .order('starts_on', { ascending: false })
      .limit(50);
    if (error) {
      if (NOT_THERE.has(error.code)) return licenceStatus([]);
      console.error('[licence] not read', error.code || '');
      return licenceStatus(null);
    }
    if (!Array.isArray(data) || data.some((r) => r.org_id !== orgId)) return licenceStatus(null);
    return licenceStatus(data);
  } catch {
    return licenceStatus(null);
  }
}
