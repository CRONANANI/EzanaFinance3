/**
 * Canonical "is this user an active partner?" check: the SINGLE definition used
 * by the post-login router (AuthCallbackClient.routeAfterSession), the
 * server-side partner route gate (requirePartner), the payout API routes,
 * GET /api/partner/status (which PartnerContext reads) and the Sonar
 * entitlement routes, so who is a partner can never drift between them (QA
 * PAR-3).
 *
 * A partner has an active row in `partners`. Nothing else makes one (Dec 27 2026): the claim
 * in app_metadata.partner_role used to be enough by itself, and it lives in the access token,
 * so someone whose partner status had ended stayed a partner until the token was renewed.
 * `profiles.is_partner` is a badge for display that the admin toggle and the application
 * approval keep in step with `partners`; it grants nothing.
 * user_metadata is NOT trusted: any user can write it with
 * supabase.auth.updateUser() (security assessment F-02).
 *
 * Isomorphic: takes any Supabase client (browser, cookie-scoped server or the
 * service-role client) plus either the resolved auth user or a bare user id.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {{ id: string } | string | null | undefined} userOrId
 * @returns {Promise<boolean>}
 */
export async function isActivePartner(supabase, userOrId) {
  if (!userOrId) return false;
  const id = typeof userOrId === 'string' ? userOrId : userOrId.id;
  if (!id) return false;
  const { data } = await getActivePartnerRow(supabase, id, 'id');
  return !!data;
}

/** The caller's active `partners` row (or null), selecting `cols`. */
export function getActivePartnerRow(supabase, userId, cols = '*') {
  return supabase
    .from('partners')
    .select(cols)
    .eq('user_id', userId)
    .eq('status', 'active')
    .maybeSingle();
}
