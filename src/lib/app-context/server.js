/**
 * Server helpers for the active application context. SERVER ONLY.
 *
 * Shared APIs and pages (Sonar, Quant Lab, plan checks) ask these for their organization or
 * partner scope, so a member of a council who is using Personal gets Personal, and nothing of
 * the council's is read. They only ever narrow: membership and partner status are checked in
 * the database every time, and routes under /api/org check membership as before.
 */
import { headers } from 'next/headers';
import { councilIsOpen, getCurrentOrgMember } from '@/lib/org-trading-server';
import { isActivePartner } from '@/lib/partner-access';
import { CONTEXT_HEADER, DEFAULT_CONTEXT, isContext } from './core';

/** The verified context of this request, from the middleware. Personal when there is none. */
export async function requestContext() {
  try {
    const c = (await headers()).get(CONTEXT_HEADER);
    return isContext(c) ? c : DEFAULT_CONTEXT;
  } catch {
    return DEFAULT_CONTEXT; /* no request: a script or a job */
  }
}

/** The caller's membership (in `orgId` when given), only while they are using Organization. */
export async function contextOrgMember(userClient, orgId) {
  if ((await requestContext()) !== 'org') return null;
  return getCurrentOrgMember(userClient, orgId).catch(() => null);
}

/** Whether a stored research run belongs to what the reader is using: council runs open in that
    council only, personal ones anywhere but another council's list. */
export const runInScope = (runOrgId, orgId) => !runOrgId || runOrgId === orgId;

/** Whether the caller is a partner using Partner. */
export async function contextIsPartner(db, user) {
  if ((await requestContext()) !== 'partner') return false;
  return isActivePartner(db, user).catch(() => false);
}

/** 'org' | 'partner' | 'regular': the seat Sonar and plan checks use. */
export async function contextSeat(userClient, user) {
  const [member, isPartner] = await Promise.all([
    contextOrgMember(userClient),
    contextIsPartner(userClient, user),
  ]);
  return { member, isPartner, version: member ? 'org' : isPartner ? 'partner' : 'regular' };
}

/** Every environment this account may open now, with its organizations. */
export async function environmentsFor(db, user) {
  const [partner, orgs] = await Promise.all([
    isActivePartner(db, user).catch(() => false),
    db
      .from('org_members')
      .select('org_id, role, organizations (id, name, university_name, is_active)')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .order('joined_at', { ascending: true })
      /* An archived council is not offered. */
      .then((r) => (r.data || []).filter(councilIsOpen)),
  ]);
  const organizations = orgs.map((m) => ({
    id: m.org_id,
    name: m.organizations?.university_name || m.organizations?.name || 'Organization',
  }));
  return { allowed: { member: true, partner, org: organizations.length > 0 }, organizations };
}
