/**
 * Sonar research engine: who is asking and what they may research
 * (Sections 7.2 and 11). Mirrors /api/sonar/query's resolution exactly, so
 * no plan restriction is bypassed: plan tier x version -> entitlements ->
 * the datasets the planner may use and the deepest research allowed.
 *
 * Guests get the free-tier entitlements and quick research.
 */
import { withTimeout } from '@/lib/with-timeout';
import { getAdminClient, getAuthUser, getUserClient } from '@/lib/supabase';
import { contextSeat } from '@/lib/app-context/server';
import { getActivePlan, getPlanTier } from '@/lib/subscription';
import { getReferralPlanOverride } from '@/lib/referrals-server';
import { getSonarEntitlements } from '@/lib/sonar/entitlements';
import { isDemoScoped } from '@/lib/auth/demo-scope';
import { entitlementsFor } from '@/lib/sonar/entitlement-scope';
import { organizationLicence } from '@/lib/sonar/licence-server';

const DEPTH_ORDER = ['quick', 'standard', 'deep'];
const DEPTH_OF = { summary: 'quick', standard: 'standard', deep: 'deep' };

/** The requested depth, never deeper than the plan allows. */
export function clampDepth(requested, allowed) {
  const r = DEPTH_ORDER.indexOf(requested);
  const a = DEPTH_ORDER.indexOf(allowed);
  if (r < 0) return allowed;
  return DEPTH_ORDER[Math.min(r, a)];
}

export async function resolveResearchAccess(request, admin, { authMs = 1500 } = {}) {
  const auth = await withTimeout(getAuthUser(request), authMs, 'auth');
  const user = auth.ok ? auth.value || null : null;
  if (!user) {
    /* Guests: free-tier datasets, no deep research (it needs an account). */
    const entitlements = {
      ...getSonarEntitlements({ planTier: 0, version: 'regular' }),
      deepRunsPerDay: 0,
      researchModes: ['quick', 'standard'],
    };
    return {
      user: null,
      entitlements,
      maxDepth: 'quick',
      scope: { userId: null, orgId: null },
      planTier: 0,
      version: 'guest',
    };
  }
  const userClient = getUserClient();
  const [{ data: profile }, seat, referralPlan] = await Promise.all([
    admin
      .from('profiles')
      .select('subscription_plan, subscription_status, one_time_plan')
      .eq('id', user.id)
      .maybeSingle(),
    /* Personal, Partner or the selected organization: the active context, checked. */
    contextSeat(userClient, user),
    getReferralPlanOverride(admin, user.id),
  ]);
  const planTier = getPlanTier(getActivePlan(profile, referralPlan));
  const { member, isPartner, version } = seat;
  const plan = getSonarEntitlements({
    planTier,
    version,
    isPartner,
    orgRole: member?.role || null,
    demo: isDemoScoped(user.app_metadata),
  });
  /* Using a council: its licence decides the datasets, when it has one (entitlement-scope.js). */
  const entitlements = member
    ? entitlementsFor(plan, {
        kind: 'organization',
        member: true,
        licence: await organizationLicence(admin, member.org_id),
      })
    : plan;
  return {
    user,
    entitlements,
    maxDepth: DEPTH_OF[entitlements.depth] || 'quick',
    scope: { userId: user.id, orgId: member?.org_id || null },
    planTier,
    version,
  };
}

/**
 * The plan a reader has now, for limiting what a stored answer shows. It reads only their plan
 * and seat. When it cannot be read, or the session is not theirs, the free plan's datasets apply:
 * a check that cannot be answered refuses.
 */
export async function currentPlanFor(
  request,
  userId,
  { resolve = resolveResearchAccess, admin = getAdminClient } = {},
) {
  const access = await Promise.resolve()
    .then(() => resolve(request, admin()))
    .catch(() => null);
  return userId && access?.user?.id === userId
    ? access.entitlements
    : { ...getSonarEntitlements({ planTier: 0, version: 'regular' }), deepRunsPerDay: 0 };
}
