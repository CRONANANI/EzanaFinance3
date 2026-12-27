/**
 * Administrative roles and what each may do. The one list: the server check (identity.js), the
 * role API, the documentation and the tests all read it. Pure.
 *
 * A role opens platform tools. It never makes anyone a partner, a council member or the owner of
 * another person's portfolio, conversations or drafts, and there is no capability that does.
 */
export const CAPABILITIES = {
  'console.access': 'Open the admin console and operator health details',
  'users.read': 'Search accounts',
  'users.manage': 'Lock, unlock and correct accounts',
  'subscriptions.manage': 'Change plans and billing access',
  'partners.manage': 'Review, grant and end partner access',
  'organizations.manage': 'Set up councils (never read their research or positions)',
  'competitions.manage': 'Create, start, score and cancel platform competitions',
  'moderation.manage': 'Act on reported community content',
  'waitlist.manage': 'Approve and reject waitlist entries',
  'content.manage': 'Publish and archive Echo articles, changelog and Kairos events',
  'platform.configure': 'API keys, industry data, Sonar benchmarks and personas',
  'audit.read': 'Read the security log',
  'maintenance.run': 'Run maintenance jobs and diagnostics',
  'roles.manage': 'Give and remove administrative roles',
  'testing.paid_features': 'Use paid features without a plan, for testing',
  'testing.sonar_limits': 'Use Sonar past the daily limits, for testing',
  'preview.samples': 'See sample content on empty pages',
  'preview.drafts': 'Preview unpublished and archived Echo articles',
};

const ALL = Object.keys(CAPABILITIES);
const STAFF = [
  'console.access',
  'moderation.manage',
  'waitlist.manage',
  'preview.samples',
  'preview.drafts',
];
const ADMINISTRATOR = ALL.filter((c) => !['roles.manage', 'subscriptions.manage'].includes(c));

export const ROLES = {
  staff: { label: 'Platform staff', rank: 1, capabilities: STAFF },
  administrator: { label: 'Administrator', rank: 2, capabilities: ADMINISTRATOR },
  super_admin: { label: 'Super Admin', rank: 3, capabilities: ALL },
};

export const isRole = (r) => Object.hasOwn(ROLES, r);
export const isCapability = (c) => Object.hasOwn(CAPABILITIES, c);

/** A role's capabilities plus any granted one by one. Managing roles is never granted that way. */
export function capabilitiesFor(role, extra = []) {
  if (!isRole(role)) return new Set();
  return new Set([
    ...ROLES[role].capabilities,
    ...(extra || []).filter((c) => isCapability(c) && c !== 'roles.manage'),
  ]);
}
