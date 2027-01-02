/**
 * Routes that require a signed-in Supabase session (middleware redirect to sign-in).
 * Partner-only routes use /auth/partner/signin when unauthenticated.
 */

export const USER_DASHBOARD_ROUTES = [
  /* Admin pages; the UI and the APIs re-check the caller's role. */
  '/admin',
  '/onboarding',
  '/select-plan',
  '/payment',
  '/home-dashboard',
  '/home',
  '/watchlist',
  '/market-analysis',
  '/community',
  '/user-profile-settings',
  '/company-research',
  '/learning-center',
  '/trading',
  '/for-the-quants',
  '/betting-markets',
  '/financial-analytics',
  '/inside-the-capitol',
  '/alternative-markets',
  '/centaur-intelligence',
  '/kairos-signal',
  '/settings',
  '/professional',
  '/employer',
  '/org-team-hub',
  /* App-shell tools that were reachable signed out (a logged-out visitor could
     click Sonar in the app nav and land inside the app). */
  '/sonar',
  '/research-copilot',
  '/terminal',
  '/org-trading',
  '/org-competitions',
];

/**
 * Public pages under a protected prefix. Nov 13 2026: a Sonar share link (/sonar/shared/[token])
 * opens with no account; the page reads only the public whitelist of one shared answer.
 */
export const PUBLIC_ROUTE_EXCEPTIONS = ['/sonar/shared'];

/** Logged-in partners; unauthenticated users go to partner login */
export const PARTNER_DASHBOARD_ROUTES = [
  '/partner-home',
  '/partner-dashboard',
  '/partner-community',
  '/partner-learning',
];

export function matchesRoutePrefix(pathname, routes) {
  return routes.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
