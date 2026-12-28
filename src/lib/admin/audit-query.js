/**
 * The filters of the security log, turned into one bounded query. Pure apart from the client it
 * is handed. Everything is chosen from fixed lists or checked for shape: nothing a caller types
 * reaches the query as text.
 */
import { isValidUuid } from '@/lib/uuid';
import { isContext } from '@/lib/app-context/core';

const LIMITS = ['global_rate_limit_hit', 'rate_limit_hit', 'auth_rate_limit_hit'];
const ADMIN = ['admin_denied', 'admin_started', 'admin_read', 'admin_action', 'admin_failed'];
const op = 'details->>operation';

/** label, and how each category narrows the log. `events` excludes "too many requests". */
export const CATEGORIES = {
  events: { label: 'All events', apply: (q) => q.not('event_type', 'like', '%rate_limit%') },
  admin: { label: 'Admin operations', apply: (q) => q.in('event_type', ADMIN) },
  denied: {
    label: 'Refused attempts',
    apply: (q) => q.in('event_type', ['admin_denied', 'app_context_denied']),
  },
  roles: { label: 'Admin roles', apply: (q) => q.in(op, ['roles.set', 'roles.revoke']) },
  locks: {
    label: 'Account locks',
    apply: (q) =>
      q.or(`event_type.in.(account_locked,account_unlocked),details->>operation.eq.users.lock`),
  },
  partners: { label: 'Partner access', apply: (q) => q.like(op, 'partners.%') },
  organizations: {
    label: 'Council access',
    apply: (q) =>
      q.or('event_type.eq.org_access_changed,details->>capability.eq.organizations.manage'),
  },
  configuration: {
    label: 'Configuration',
    apply: (q) =>
      q
        .in('details->>capability', ['platform.configure', 'subscriptions.manage'])
        .neq('event_type', 'admin_read'),
  },
  signin: {
    label: 'Sign-in',
    apply: (q) => q.in('event_type', ['mfa_passed', 'mfa_failed', 'auth_rate_limit_hit']),
  },
  limits: { label: 'Too many requests', apply: (q) => q.in('event_type', LIMITS) },
};
export const SEVERITIES = ['info', 'warning', 'critical'];
export const OUTCOMES = ['succeeded', 'failed', 'not_run', 'started'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function applyFilters(query, params) {
  const get = (k) => params.get(k) || '';
  let q = (
    Object.hasOwn(CATEGORIES, get('category')) ? CATEGORIES[get('category')] : CATEGORIES.events
  ).apply(query);
  if (isValidUuid(get('actor'))) q = q.eq('actor_id', get('actor'));
  if (isValidUuid(get('target'))) q = q.eq('target_id', get('target'));
  if (isValidUuid(get('organization'))) q = q.eq('details->>organization_id', get('organization'));
  if (SEVERITIES.includes(get('severity'))) q = q.eq('severity', get('severity'));
  if (OUTCOMES.includes(get('outcome'))) q = q.eq('details->>outcome', get('outcome'));
  if (isContext(get('context'))) q = q.eq('details->>context', get('context'));
  if (DAY.test(get('from'))) q = q.gte('created_at', `${get('from')}T00:00:00Z`);
  if (DAY.test(get('to'))) q = q.lte('created_at', `${get('to')}T23:59:59.999Z`);
  const before = Date.parse(get('before'));
  if (Number.isFinite(before)) q = q.lt('created_at', new Date(before).toISOString());
  return q;
}

/* What may leave the server from a row's details: codes and ids. Anything else is dropped, also
   for rows written before the writer had this rule. */
const SHOWN = [
  'operation',
  'capability',
  'method',
  'actor_type',
  'service',
  'role',
  'authority',
  'session_level',
  'resource_type',
  'resource_id',
  'organization_id',
  'context',
  'request_id',
  'authorization',
  'outcome',
  'reason',
  'status',
  'new_role',
  'unlock',
  'from',
  'to',
  'active',
  'rows',
  'path',
  'requested',
];
const SAFE = /^[A-Za-z0-9][A-Za-z0-9 ._:/@[\]-]{0,119}$/;
export function shownDetails(details) {
  const out = {};
  for (const k of SHOWN) {
    const v = details?.[k];
    if (typeof v === 'boolean' || typeof v === 'number') out[k] = v;
    else if (typeof v === 'string' && SAFE.test(v) && !/@.+\./.test(v)) out[k] = v;
  }
  return out;
}

/** A start with no result: the request ended before its outcome was written. */
export function unfinished(rows, finishedIds, now = Date.now()) {
  return new Set(
    rows
      .filter(
        (r) =>
          r.event_type === 'admin_started' &&
          now - Date.parse(r.created_at) > 120_000 &&
          !finishedIds.has(r.details?.request_id),
      )
      .map((r) => r.id),
  );
}
