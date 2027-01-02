/**
 * Every administrative operation, in one list. A route handler runs through withAdmin(id, …),
 * which reads its rule here. The CI gate (scripts/check-admin-security.mjs) fails when an admin
 * route is missing from this list, does not match it, or changes something without an audit
 * entry. The inventory in docs/security/ADMIN_ROUTES.md is generated from it. Pure.
 *
 *   capability  what the caller must hold (capabilities.js)
 *   kind        read       nothing changes
 *               write      changes something; the result is audited
 *               sensitive  accounts, access or money: the start must be recorded before
 *                          anything changes, and a recent second step is asked for once
 *                          ADMIN_MFA_ENFORCED is on
 *   resource    what it acts on, for the audit entry
 *   auditRead   a read that shows personal information: also audited
 *   services    machine credentials that may run it (service.js); servicesOnly = no person can
 *   mfa         'always' = a second step is required now, not only once enforced
 */
const op = (route, method, capability, kind, resource, extra = {}) => ({
  route,
  method,
  capability,
  kind,
  resource,
  ...extra,
});
const A = '/api/admin';
const E = '/api/echo/admin';

export const ADMIN_OPERATIONS = {
  /* Roles and the security log */
  'roles.list': op(`${A}/roles`, 'GET', 'roles.manage', 'read', 'admin_role', { auditRead: true }),
  'roles.set': op(`${A}/roles`, 'POST', 'roles.manage', 'sensitive', 'admin_role', {
    mfa: 'always',
  }),
  'roles.revoke': op(`${A}/roles`, 'DELETE', 'roles.manage', 'sensitive', 'admin_role', {
    mfa: 'always',
  }),
  'audit.list': op(`${A}/audit`, 'GET', 'audit.read', 'read', 'security_log', { auditRead: true }),

  /* Accounts */
  'users.list': op(`${A}/users/list`, 'GET', 'users.read', 'read', 'user', { auditRead: true }),
  'users.list.probe': op(`${A}/users/list`, 'OPTIONS', 'users.read', 'read', 'user'),
  'users.lock': op(`${A}/lock-user`, 'POST', 'users.manage', 'sensitive', 'user'),
  'users.reset-brokerage': op(
    `${A}/snaptrade/reset-user`,
    'POST',
    'users.manage',
    'sensitive',
    'user',
  ),

  /* Demo accounts for prospects (src/lib/demo) */
  'demo.list': op(`${A}/demo-access`, 'GET', 'users.manage', 'read', 'demo_access', {
    auditRead: true,
  }),
  'demo.create': op(`${A}/demo-access`, 'POST', 'users.manage', 'sensitive', 'demo_access'),
  'demo.change': op(`${A}/demo-access`, 'PATCH', 'users.manage', 'sensitive', 'demo_access'),

  'elo.award': op(`${A}/elo/award`, 'POST', 'users.manage', 'write', 'user'),
  'elo.reconcile': op(`${A}/elo/reconcile`, 'POST', 'users.manage', 'write', 'user'),
  'elo.self-test': op(`${A}/elo/self-test`, 'POST', 'maintenance.run', 'write', 'user'),
  'elo.backfill': op(`${A}/elo/backfill`, 'POST', 'maintenance.run', 'write', 'user_elo'),

  /* Councils: whether one is open. Never what is in it. */
  'organizations.list': op(
    `${A}/organizations`,
    'GET',
    'organizations.manage',
    'read',
    'organization',
    { auditRead: true },
  ),
  'organizations.archive': op(
    `${A}/organizations`,
    'POST',
    'organizations.manage',
    'sensitive',
    'organization',
  ),
  'organizations.hold': op(
    `${A}/organizations/hold`,
    'POST',
    'organizations.manage',
    'sensitive',
    'organization',
  ),

  /* Partners */
  'partners.set': op(`${A}/users/partner-flag`, 'POST', 'partners.manage', 'sensitive', 'partner'),
  'partners.applications': op(
    `${A}/partner-applications`,
    'GET',
    'partners.manage',
    'read',
    'partner_application',
    { auditRead: true },
  ),
  'partners.review': op(
    `${A}/partner-applications/[id]`,
    'POST',
    'partners.manage',
    'sensitive',
    'partner_application',
  ),
  'partners.invites': op(
    `${A}/partner-invites`,
    'GET',
    'partners.manage',
    'read',
    'partner_invite',
  ),
  'partners.invite': op(
    `${A}/partner-invites`,
    'POST',
    'partners.manage',
    'sensitive',
    'partner_invite',
  ),
  'partners.invite-revoke': op(
    `${A}/partner-invites`,
    'DELETE',
    'partners.manage',
    'write',
    'partner_invite',
  ),

  /* The Council Directory: listings, claims, pilots, demonstration passes. Never what is in a council. */
  'councils.list': op(`${A}/councils`, 'GET', 'organizations.manage', 'read', 'council_listing', {
    auditRead: true,
  }),
  'councils.change': op(
    `${A}/councils`,
    'POST',
    'organizations.manage',
    'sensitive',
    'council_listing',
  ),

  /* Employers and what each partner may do. Never who can be found, and nobody's profile. */
  'network.list': op(`${A}/network`, 'GET', 'partners.manage', 'read', 'employer', {
    auditRead: true,
  }),
  'network.decide': op(`${A}/network`, 'POST', 'partners.manage', 'sensitive', 'employer'),
  'network.grant': op(`${A}/network`, 'PUT', 'partners.manage', 'sensitive', 'employer'),

  /* Competitions */
  'competitions.create': op(
    `${A}/competitions`,
    'POST',
    'competitions.manage',
    'write',
    'competition',
  ),
  'competitions.update': op(
    `${A}/competitions`,
    'PATCH',
    'competitions.manage',
    'write',
    'competition',
    { services: ['competitions'] },
  ),

  /* Community */
  'moderation.queue': op(`${A}/moderation`, 'GET', 'moderation.manage', 'read', 'content_report', {
    auditRead: true,
  }),
  'moderation.act': op(`${A}/moderation`, 'POST', 'moderation.manage', 'write', 'content_report'),

  /* Waitlist */
  'waitlist.list': op(`${A}/waitlist`, 'GET', 'waitlist.manage', 'read', 'waitlist'),
  'waitlist.approve': op(
    `${A}/waitlist/[id]/approve`,
    'POST',
    'waitlist.manage',
    'write',
    'waitlist',
  ),
  'waitlist.reject': op(
    `${A}/waitlist/[id]/reject`,
    'POST',
    'waitlist.manage',
    'write',
    'waitlist',
  ),

  /* Published content */
  'changelog.probe': op(`${A}/changelog`, 'OPTIONS', 'content.manage', 'read', 'changelog'),
  'changelog.create': op(`${A}/changelog`, 'POST', 'content.manage', 'write', 'changelog'),
  'changelog.update': op(`${A}/changelog`, 'PATCH', 'content.manage', 'write', 'changelog'),
  'changelog.delete': op(`${A}/changelog`, 'DELETE', 'content.manage', 'write', 'changelog'),
  'kairos.probe': op(`${A}/kairos/events`, 'OPTIONS', 'content.manage', 'read', 'kairos_event'),
  'kairos.create': op(`${A}/kairos/events`, 'POST', 'content.manage', 'write', 'kairos_event'),
  'kairos.update': op(`${A}/kairos/events`, 'PATCH', 'content.manage', 'write', 'kairos_event'),
  'kairos.delete': op(`${A}/kairos/events`, 'DELETE', 'content.manage', 'write', 'kairos_event'),
  'echo.archive': op(`${E}/archive`, 'POST', 'content.manage', 'write', 'echo_article'),
  'echo.restore': op(`${E}/archive`, 'DELETE', 'content.manage', 'write', 'echo_article'),
  'echo.archived': op(`${E}/archived-articles`, 'GET', 'content.manage', 'read', 'echo_article'),
  'echo.reddit': op(`${E}/post-to-reddit`, 'POST', 'content.manage', 'write', 'echo_article'),
  'echo.reddit.run': op(`${E}/post-to-reddit`, 'GET', 'content.manage', 'write', 'echo_article', {
    services: ['cron'],
    servicesOnly: true,
  }),
  'echo.reseed': op(`${E}/reseed`, 'POST', 'content.manage', 'write', 'echo_article'),

  /* Platform configuration */
  'api-requests.list': op(`${A}/api-requests`, 'GET', 'platform.configure', 'read', 'api_request', {
    auditRead: true,
  }),
  'api-requests.review': op(
    `${A}/api-requests/[id]`,
    'POST',
    'platform.configure',
    'sensitive',
    'api_request',
  ),
  'api-keys.revoke': op(
    `${A}/api-keys/[id]/revoke`,
    'POST',
    'platform.configure',
    'sensitive',
    'api_key',
  ),
  'industries.read': op(`${A}/industries`, 'GET', 'platform.configure', 'read', 'industry_data', {
    hide: true,
  }),
  'industries.change': op(
    `${A}/industries`,
    'POST',
    'platform.configure',
    'write',
    'industry_data',
    { hide: true },
  ),
  'sonar.learning': op(
    `${A}/sonar/learning`,
    'GET',
    'platform.configure',
    'read',
    'sonar_learning',
  ),
  'sonar.learning.move': op(
    `${A}/sonar/learning`,
    'POST',
    'platform.configure',
    'sensitive',
    'sonar_learning',
  ),
  'sonar.bench.read': op(
    `${A}/sonar/model-bench`,
    'GET',
    'platform.configure',
    'read',
    'sonar_benchmark',
  ),
  'sonar.bench.run': op(
    `${A}/sonar/model-bench`,
    'POST',
    'platform.configure',
    'write',
    'sonar_benchmark',
  ),
  'sonar.readiness.read': op(
    '/api/admin/sonar/readiness',
    'GET',
    'maintenance.run',
    'read',
    'dataset_readiness',
  ),
  'sonar.models.read': op(
    `${A}/sonar/models`,
    'GET',
    'platform.configure',
    'read',
    'sonar_model_limits',
  ),
  'sonar.models.set': op(
    `${A}/sonar/models`,
    'POST',
    'platform.configure',
    'sensitive',
    'sonar_model_limits',
  ),
  'rag.read': op(`${A}/rag`, 'GET', 'platform.configure', 'read', 'help_search'),

  /* Maintenance */
  'changelog.backfill': op(
    `${A}/changelog/backfill`,
    'POST',
    'maintenance.run',
    'write',
    'changelog',
    { services: ['cron'] },
  ),
  'changelog.backfill-daily': op(
    `${A}/changelog/backfill-daily`,
    'POST',
    'maintenance.run',
    'write',
    'changelog',
    { services: ['cron'] },
  ),
  'changelog.diagnose': op(
    `${A}/changelog/diagnose`,
    'GET',
    'maintenance.run',
    'read',
    'changelog',
    { services: ['cron'] },
  ),
  'portfolio-snapshot.run': op(
    `${A}/portfolio-snapshot/run`,
    'POST',
    'maintenance.run',
    'write',
    'maintenance_job',
    { services: ['cron'] },
  ),
  'avatars-bucket.ensure': op(
    `${A}/ensure-avatars-bucket`,
    'POST',
    'maintenance.run',
    'write',
    'storage_bucket',
    { services: ['cron'] },
  ),
  'institutions.refresh': op(
    `${A}/institutions/refresh`,
    'POST',
    'maintenance.run',
    'write',
    'maintenance_job',
  ),
  'snaptrade.brokers': op(
    `${A}/snaptrade/brokers`,
    'GET',
    'maintenance.run',
    'read',
    'brokerage_list',
  ),
  'snaptrade.diagnose': op(
    `${A}/snaptrade/diag`,
    'GET',
    'maintenance.run',
    'read',
    'brokerage_list',
  ),
  'snaptrade.refresh': op(
    `${A}/snaptrade/refresh-brokerages`,
    'POST',
    'maintenance.run',
    'write',
    'brokerage_list',
  ),
  'snaptrade.refresh.probe': op(
    `${A}/snaptrade/refresh-brokerages`,
    'OPTIONS',
    'maintenance.run',
    'read',
    'brokerage_list',
  ),

  /* Outside /api/admin, for administrators only */
  'personas.create': op('/api/personas', 'POST', 'platform.configure', 'write', 'persona'),
  'sonar.health': op('/api/sonar/health', 'GET', 'maintenance.run', 'read', 'sonar'),
};
