/**
 * Competition-only accounts (Dec 2026).
 *
 * A player who signs up from a hosted game's page gets an account whose
 * app_metadata.access_scope is 'competition' (set with the service role at
 * creation; never from user_metadata or the client). The middleware enforces
 * the scope on the server for every page and API request:
 *
 *   - Pages: everything under the app's protected prefixes redirects to
 *     /c/full-access, which explains the waitlist. Game pages (/c/...),
 *     auth pages and public pages work as for anyone.
 *   - APIs: only the routes a player needs answer; every other /api route
 *     returns 403, whether the session comes from the cookie or a Bearer
 *     token.
 *
 * The scope is removed (full access) when the player is approved from the
 * waitlist or becomes a partner. A stale token can only keep the scope a
 * little longer, never grant more.
 *
 * Pure: imported by the middleware (edge runtime).
 */

/** Page prefixes a competition-only account may open under the protected app. */
export const COMPETITION_SCOPE_PAGES = Object.freeze(['/professional']);

/** API prefixes a competition-only account may call. */
export const COMPETITION_SCOPE_APIS = Object.freeze([
  '/api/retail-competitions',
  '/api/auth/',
  /* A professional profile is free for every account, a player's too. It opens nothing else. */
  '/api/professional',
  '/api/health',
]);

export const COMPETITION_FULL_ACCESS_PAGE = '/c/full-access';

export function isCompetitionScoped(appMetadata) {
  return Boolean(appMetadata && appMetadata.access_scope === 'competition');
}

const under = (path, prefix) =>
  prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix || path.startsWith(`${prefix}/`);

export function competitionApiAllowed(pathname) {
  return COMPETITION_SCOPE_APIS.some((p) => under(pathname, p));
}

export function competitionPageAllowed(pathname) {
  return COMPETITION_SCOPE_PAGES.some((p) => under(pathname, p));
}
