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
 * No licence is ever assumed. What a council gets depends on what is on record (LICENCE_STATES below):
 *
 *   legacy                       no licence was ever entered: as before, each member by their own
 *                                subscription, until the owner decides the commercial policy
 *   active site, active pilot    the licence
 *   future                       the first licence has not started: as legacy until its first day
 *   expired, suspended, ended    the council had a licence and has none today. A member's own subscription
 *                                does not bring back what the council lost: council research shows the
 *                                datasets everybody has, and the council's own records
 *   unreadable                   the same, because a check that cannot be answered refuses
 *
 * One member's subscription never opens a dataset for another. Personal research is not touched by any of this.
 *
 * Pure. Tested in scripts/check-sonar-entitlement-scope.mjs.
 */
import { ALL_DATASET_IDS, getSonarEntitlements } from './entitlements.js';

export const ENTITLEMENT_SCOPE_VERSION = 'entitlement-scope-v2';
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

export const LICENCE_STATES = [
  'legacy',
  'site',
  'pilot',
  'future',
  'expired',
  'suspended',
  'ended',
  'unreadable',
];
const LOST = new Set(['expired', 'suspended', 'ended', 'unreadable']);

/**
 * What the licences of one council say today.
 * @param {object[]|null} rows  every licence of the council, or null when they could not be read
 * @returns {{ state: string, licence: object|null, until: string|null }}  `licence` only when one is active
 */
export function licenceStatus(rows, today = new Date().toISOString().slice(0, 10)) {
  const at = (state, licence = null, until = null) => ({ state, licence, until });
  if (!Array.isArray(rows)) return at('unreadable');
  if (!rows.length) return at('legacy');
  const now = rows.map((r) => activeLicence(r, today)).filter(Boolean);
  /* Two that cover today say two things. */
  if (now.length > 1) return at('unreadable');
  if (now.length)
    return ['site', 'pilot'].includes(now[0].kind)
      ? at(now[0].kind, now[0], now[0].endsOn)
      : at('unreadable');
  const from = (r) => String(r.starts_on || '').slice(0, 10);
  const begun = rows.filter((r) => from(r) && from(r) <= today);
  /* Only what has begun can have been lost. The one that began last says how. */
  if (!begun.length) return at('future');
  const last = begun.sort((a, b) => from(b).localeCompare(from(a)))[0];
  if (last.status === 'suspended' || last.status === 'ended') return at(last.status);
  const to = String(last.ends_on || '').slice(0, 10);
  return last.status === 'active' && to && to < today ? at('expired', null, to) : at('unreadable');
}

/**
 * @param {{ kind: string, plan: { datasets: string[] }, licence?: object|null, member?: boolean }} q
 *   plan      the reader's own entitlements
 *   licence   licenceStatus() of the council the research belongs to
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
  const state = licence?.state || 'unreadable';
  const out = (datasets, governedBy) => ({ datasets, governedBy, licence: state });
  if (state === 'legacy' || state === 'future') return out(own, 'person');
  const theirs = [
    ...(LOST.has(state) ? PUBLIC_DATASETS : licence.licence?.datasets || []),
    'org-internal',
  ];
  return by === 'both'
    ? out(
        theirs.filter((d) => own.includes(d)),
        'both',
      )
    : out(theirs, 'organization');
}

/** The reader's entitlements for one kind of research. */
export function entitlementsFor(plan, q) {
  const { datasets, governedBy, licence = null } = resolveEntitlement({ ...q, plan });
  return { ...plan, datasets, governedBy, licenceState: licence };
}
