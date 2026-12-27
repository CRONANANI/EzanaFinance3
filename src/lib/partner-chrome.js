/**
 * Where the Partner shell shows (nav, phone bar, theme, ribbon).
 *
 * The active application context decides (src/lib/app-context/core.js), on every app page, so
 * the shell never changes halfway through a visit. Partner status alone never shows it.
 */
import { isAppShellRoute } from '@/lib/route-shell';

/** Research pages that also carry the partner ribbon. */
export const PARTNER_RESEARCH_ROUTES = [
  '/inside-the-capitol',
  '/company-research',
  '/market-analysis',
  '/for-the-quants',
  '/betting-markets',
  '/ezana-echo',
  '/alternative-markets',
  '/financial-analytics',
  '/centaur-intelligence',
  '/kairos-signal',
];

const under = (pathname, routes) =>
  routes.some((r) => pathname === r || pathname.startsWith(`${r}/`));

export function isPartnerShell(pathname, context) {
  if (!pathname || context !== 'partner') return false;
  return pathname.startsWith('/partner-') || isAppShellRoute(pathname);
}

export const isPartnerResearchRoute = (pathname) =>
  Boolean(pathname) && under(pathname, PARTNER_RESEARCH_ROUTES);
