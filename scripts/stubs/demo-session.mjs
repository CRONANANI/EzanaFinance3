/* The signed-in account and the limiter, as check-demo-access.mjs sets them on globalThis.demoTest:
   { user, profile, allow(key, limit), hits: [] } */
const t = () => globalThis.demoTest;
const claims = (user) => ({ sub: user.id, app_metadata: user.app_metadata, session_id: 's' });

export function createServerClient() {
  const read = {
    select: () => read,
    eq: () => read,
    limit: () => read,
    maybeSingle: async () => ({ data: t().profile, error: null }),
  };
  return {
    auth: {
      getUser: async () => ({ data: { user: t().user }, error: null }),
      getClaims: async () => ({
        data: t().user ? { claims: claims(t().user) } : null,
        error: null,
      }),
      getSession: async () => ({ data: { session: null } }),
      signOut: async () => {
        t().signedOut = true;
        return {};
      },
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1' } }) },
    },
    from: () => read,
    rpc: async () => ({ data: null, error: null }),
  };
}
export const checkRateLimit = async (key, limit, windowMs, opts = {}) => {
  t().hits.push({ key, limit, ...opts });
  return { allowed: t().allow ? t().allow(key, limit) : true, resetAt: new Date(), remaining: 1 };
};
export const logSecurityEvent = async () => {};
