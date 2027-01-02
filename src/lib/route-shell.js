/**
 * Route shell helpers — derive the body classes that key off route
 * segments, so the root layout can apply them in SSR (eliminating the
 * first-paint race that used to happen when the dashboard layout added
 * them inside a `useEffect`).
 *
 * This runs server-side from `src/app/layout.js` using the pathname
 * forwarded by middleware. It must stay in plain JS with no React / Next
 * imports so it can be shared by the client-side dashboard layout below
 * for idempotent synchronization during client-side navigation.
 */

import {
  matchesRoutePrefix,
  PARTNER_DASHBOARD_ROUTES,
  USER_DASHBOARD_ROUTES,
} from '@/lib/auth/protected-routes';

/* Dashboard = the logged-in app shell (everything inside src/app/(dashboard)).
   Kept in sync with USER_DASHBOARD_ROUTES + PARTNER_DASHBOARD_ROUTES so any
   new protected route automatically gets the right body classes. */
const DASHBOARD_ROUTE_PREFIXES = Array.from(
  new Set([...USER_DASHBOARD_ROUTES, ...PARTNER_DASHBOARD_ROUTES]),
);

/* Signed-in app pages that are not behind the middleware's sign-in redirect. */
const APP_SHELL_EXTRAS = [
  '/ezana-echo',
  '/profile',
  '/leaderboard',
  '/badges',
  '/changelog',
  '/council-rankings',
  '/councils',
  '/real-estate',
];

const MARKET_ANALYSIS_PATH = '/market-analysis';

export function isDashboardRoute(pathname) {
  if (!pathname) return false;
  return matchesRoutePrefix(pathname, DASHBOARD_ROUTE_PREFIXES);
}

/** Any page of the signed-in app, whichever environment is showing it. */
export function isAppShellRoute(pathname) {
  return (
    isDashboardRoute(pathname) || (!!pathname && matchesRoutePrefix(pathname, APP_SHELL_EXTRAS))
  );
}

export function isMarketAnalysisRoute(pathname) {
  return pathname === MARKET_ANALYSIS_PATH;
}

/* Individual Echo article pages (a slug after /ezana-echo/), excluding the
   archived list and author pages — these get a force-white shell. Kept in sync
   with the client predicate in the dashboard layout. */
export function isEchoArticleRoute(pathname) {
  return (
    !!pathname &&
    pathname.startsWith('/ezana-echo/') &&
    pathname !== '/ezana-echo/archived' &&
    !pathname.startsWith('/ezana-echo/author/')
  );
}

/**
 * Given a request pathname, return the list of body classes that the
 * dashboard layout would normally add via useEffect. Used server-side to
 * bake them into the SSR HTML so the nav / page shell never paint without
 * them on Home or Dashboard.
 *
 * Deliberately omits `light-mode` — that's owned by `getServerTheme()`
 * and applied separately in the root layout.
 */
export function resolveRouteShellClasses(pathname, context = null) {
  const classes = [];
  const onDashboard = isDashboardRoute(pathname);
  if (onDashboard) {
    classes.push('dashboard-page');
    /* The middleware forwards the active context, so the Partner shell is right in the first
       paint on shared pages too. */
    if (context === 'partner') {
      classes.push('partner-app');
    } else {
      classes.push('route-regular-dashboard');
    }
  }
  if (isMarketAnalysisRoute(pathname)) {
    classes.push('route-market-analysis');
  }
  if (isEchoArticleRoute(pathname)) {
    classes.push('route-echo-article');
  }
  return classes;
}
