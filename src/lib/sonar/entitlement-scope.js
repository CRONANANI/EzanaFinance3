/**
 * Whose entitlement decides what a piece of research shows (Phase V-B, Dec 28 2026).
 *
 * A person's subscription governs that person's research. A council's research is the council's, so
 * what its members may read in it follows the council's own licence, together with what each member may
 * open today (their role, checked before this and by the database). A public link is read by anyone, so
 * it shows only what anyone may read.
 *
 *   kind                       governed by
 *   personal                   the person's subscription
 *   personal_portfolio         the person's subscription
 *   organization               the council's licence
 *   organization_portfolio     the council's licence
 *   council_library            the council's licence
 *   investment_committee       the council's licence
 *   imported_from_personal     both: a dataset has to be in each
 *   public_link                the datasets of the free plan
 *
 * No licence is ever assumed. A council with none on record (docs/security/sql/10), or one that cannot
 * be read, is governed as before: each member by their own subscription. One member's subscription never
 * opens a dataset for another.
 *
 * Pure. Tested in scripts/check-sonar-entitlement-scope.mjs.
 */
import { ALL_DATASET_IDS, getSonarEntitlements } from './entitlements.js';

export const ENTITLEMENT_SCOPE_VERSION = 'entitlement-scope-v1';
export const RESEARCH_KINDS = {
  personal: 'person',
  personal_portfolio: 'person',
  organization: 'council',
  organization_portfolio: 'council',
  council_library: 'council',
  investment_committee: 'council',
  imported_from_personal: 'both',
  public_link: 'public',
};
/* What a licence can hold. The council's own records come with membership and a partner's with being
   one; neither is sold. */
export const LICENSABLE = ALL_DATASET_IDS.filter(
  (d) => !['org-internal', 'partner-analytics'].includes(d),
);
export const PUBLIC_DATASETS = getSonarEntitlements({ planTier: 0, version: 'regular' }).datasets;

/** A licence row that counts today, or null. Anything unclear is null. */
export function activeLicence(row, today = new Date().toISOString().slice(0, 10)) {
  if (!row || row.status !== 'active' || !Array.isArray(row.datasets)) return null;
  const from = String(row.starts_on || '');
  const to = row.ends_on ? String(row.ends_on) : null;
  if (!/^\d{4}-\d{2}-\d{2}/.test(from) || from.slice(0, 10) > today) return null;
  if (to && !(to.slice(0, 10) >= today)) return null;
  const datasets = LICENSABLE.filter((d) => row.datasets.includes(d));
  return { orgId: row.org_id, datasets, kind: row.kind || null, endsOn: to };
}

/**
 * @param {{ kind: string, plan: { datasets: string[] }, licence?: object|null, member?: boolean }} q
 *   plan      the reader's own entitlements
 *   licence   activeLicence() of the council the research belongs to
 *   member    the reader is an active member of it, checked on the server
 * @returns {{ datasets: string[], governedBy: 'person'|'organization'|'both'|'public'|'none' }}
 */
export function resolveEntitlement({ kind, plan, licence = null, member = false }) {
  const own = plan?.datasets || PUBLIC_DATASETS;
  const by = RESEARCH_KINDS[kind];
  if (by === 'public') return { datasets: PUBLIC_DATASETS, governedBy: 'public' };
  if (by === 'person') return { datasets: own, governedBy: 'person' };
  /* An unknown kind, or a council the reader is not in: nothing beyond what anyone may read. */
  if (!by || !member) return { datasets: [], governedBy: 'none' };
  if (!licence) return { datasets: own, governedBy: 'person' };
  const theirs = [...licence.datasets, 'org-internal'];
  if (by === 'both') return { datasets: theirs.filter((d) => own.includes(d)), governedBy: 'both' };
  return { datasets: theirs, governedBy: 'organization' };
}

/** The reader's entitlements for one kind of research. */
export function entitlementsFor(plan, q) {
  const { datasets, governedBy } = resolveEntitlement({ ...q, plan });
  return { ...plan, datasets, governedBy };
}
