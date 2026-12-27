/**
 * How strongly this session was signed in, read from the access token Supabase just verified.
 *
 * Dec 27 2026: pages enforced the second step by default while API routes did it only when
 * MFA_ENFORCED was exactly 'true', so a password alone still reached the APIs of an account
 * that has a second step. Both now use this one rule: on, unless MFA_ENFORCED is 'false'.
 */
function claims(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)));
  } catch {
    return null;
  }
}

export const mfaEnforced = (env = process.env) => env.MFA_ENFORCED !== 'false';
export const hasSecondFactor = (user) =>
  (user?.factors || []).some((f) => f?.status === 'verified');

/* Only the credential that authenticated this request counts. ctx comes from getAuthContext:
   accessToken is set when a Bearer token passed getUser(); otherwise the cookie session did.
   A forged token next to a password-only session must not lend it its level. */
async function verifiedClaims(ctx) {
  if (ctx?.accessToken) return claims(ctx.accessToken);
  if (!ctx?.supabase) return null;
  const { data } = await ctx.supabase.auth.getSession();
  return data?.session?.access_token ? claims(data.session.access_token) : null;
}

/** @returns {Promise<{ aal: string|null, secondStepAt: number|null }>} ms of the last code */
export async function assurance(ctx) {
  const c = await verifiedClaims(ctx);
  const at = (c?.amr || [])
    .filter((m) => m && typeof m === 'object' && /totp|webauthn|phone/.test(m.method || ''))
    .map((m) => Number(m.timestamp) * 1000)
    .filter(Number.isFinite);
  return { aal: c?.aal || null, secondStepAt: at.length ? Math.max(...at) : null };
}

/** The account has a second step and this session has not passed it.
    @param {{user: object|null, supabase?: object|null, accessToken?: string|null}} ctx */
export async function mfaRequired(ctx) {
  if (!ctx?.user || !mfaEnforced() || !hasSecondFactor(ctx.user)) return false;
  return (await assurance(ctx)).aal !== 'aal2';
}
