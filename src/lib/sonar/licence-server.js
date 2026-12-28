/**
 * The licence a council holds (docs/security/sql/10_ORGANIZATION_LICENCES.md). SERVER ONLY. Read with the
 * server's client, because members do not read commercial terms. The caller has checked membership.
 * A council with no row, a table that is not there and a database that does not answer are all "none".
 */
import { activeLicence } from './entitlement-scope';

const NOT_THERE = new Set(['42P01', 'PGRST205']);

export async function organizationLicence(admin, orgId) {
  if (!admin || !orgId) return null;
  try {
    const { data, error } = await admin
      .from('organization_licences')
      .select('org_id, kind, status, datasets, starts_on, ends_on')
      .eq('org_id', orgId)
      .eq('status', 'active')
      .limit(2);
    if (error) {
      if (!NOT_THERE.has(error.code)) console.error('[licence] not read', error.code || '');
      return null;
    }
    /* Two active rows say two things. */
    return data?.length === 1 && data[0].org_id === orgId ? activeLicence(data[0]) : null;
  } catch {
    return null;
  }
}
