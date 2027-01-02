/**
 * Phase 7 recruiting-signal helpers. Consent is load-bearing: these gates are the
 * single source of truth for "may this student be surfaced, and to whom". Default
 * is none/private; opt-in only; a revocation (revoked_at set) removes the student
 * from every downstream view immediately.
 *
 * These read consent and nothing else. Who is an employer is decided by a verified
 * membership (`employer_seat`, SQL 24), never by a firm's name: the query that went by
 * the name a judge gave was removed on January 2, 2027, before any route used it.
 */

/** May the student's pitch be shown to JUDGES (judges_only or wider)? */
export function consentAllowsJudges(optin) {
  if (!optin || !optin.consented || optin.revoked_at) return false;
  return optin.consent_scope === 'judges_only' || optin.consent_scope === 'sponsoring_firms';
}

/** May the student be surfaced to SPONSORING FIRMS for recruiting? */
export function consentAllowsFirms(optin) {
  if (!optin || !optin.consented || optin.revoked_at) return false;
  return optin.consent_scope === 'sponsoring_firms';
}
