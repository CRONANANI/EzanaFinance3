'use client';

import { useEffect, useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { usePartner } from '@/contexts/PartnerContext';
import { matchesPartnerRouteList, PARTNER_SHARED_APP_ROUTES } from '@/lib/partner-chrome';
import { MobileBottomNav } from '@/components/Layout/MobileBottomNav';
import { DashboardTrialShell } from '@/components/DashboardTrialShell';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { TutorialWalkthrough } from '@/components/TutorialWalkthrough';
import { BetaLockGate } from '@/components/beta/BetaLockGate';
import { useWatchlistPriceAlerts } from '@/hooks/useWatchlistPriceAlerts';
/* Moved down from the root layout: these six have no consumers outside this
   segment, so hoisting them here keeps marketing and auth routes from paying
   for dashboard state. Order matters only in that SettingsProvider reads
   useTheme and OrgThemeProvider reads useOrg; both of those stay in the root
   layout, above this one. */
import { SettingsProvider } from '@/contexts/SettingsContext';
import { ActiveTaskProvider } from '@/contexts/ActiveTaskContext';
import { CongressProvider } from '@/contexts/CongressContext';
import { PinnedCardsProvider } from '@/contexts/PinnedCardsContext';
import { BeginnerLevelProvider } from '@/contexts/BeginnerLevelContext';
import { OrgThemeProvider } from '@/components/org/OrgThemeProvider';
import { SonarCompanionProvider } from '@/components/sonar/companion/SonarCompanionProvider';
import { SonarPageProvider } from '@/components/sonar/companion/SonarCompanionContext';
import '@/components/Layout/mobile-bottom-nav.css';
import './layout.css';
import './dashboard-polish.css';

/* `useLayoutEffect` runs synchronously after DOM mutation but before the
   browser paints — so any correction to body classes happens in the same
   frame as hydration, never as a visible flash. Falls back to useEffect
   during SSR where useLayoutEffect is a no-op (and would warn). */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export default function DashboardLayout({ children }) {
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const { partnerMode, isLoading } = usePartner();

  // Track the previous route in sessionStorage so the Settings page's
  // "Back to {Page}" button knows where the user actually came from.
  // Skipped when the user is on /settings itself — we want to preserve
  // the route they navigated FROM, not let /settings overwrite itself.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (pathname && pathname !== '/settings' && !pathname.startsWith('/settings/')) {
      try {
        window.sessionStorage.setItem('previous-route', pathname);
      } catch {
        /* sessionStorage unavailable — ignore */
      }
    }
  }, [pathname]);

  // Runs the watchlist price-alert poller for the whole logged-in session.
  // Safe on every dashboard route — it's a no-op when the user has no
  // watchlists with alerts enabled.
  useWatchlistPriceAlerts();

  const isMarketAnalysisFullscreen = pathname === '/market-analysis';
  /* /sonar renders the datasets Sonar full bleed, like /market-analysis, but
     without the market-analysis body class. */
  const isSonarStage = pathname === '/sonar';
  const isEchoArticle =
    !!pathname &&
    pathname.startsWith('/ezana-echo/') &&
    pathname !== '/ezana-echo/archived' &&
    !pathname.startsWith('/ezana-echo/author/');
  const isPartnerRoute = pathname?.startsWith('/partner-');
  const isSharedPartner =
    !isLoading && partnerMode && matchesPartnerRouteList(pathname ?? '', PARTNER_SHARED_APP_ROUTES);
  const isPartnerExperience = isPartnerRoute || isSharedPartner;

  /* Body classes (`dashboard-page`, `route-regular-dashboard`,
     `route-market-analysis`) are ALSO applied server-side by the root
     layout based on the forwarded pathname (see lib/route-shell.js). The
     effects below are kept to:
       - Keep classes in sync during client-side navigation between
         dashboard segments (SPA transitions don't re-run the server
         layout).
       - Promote a shared-partner viewer (detected only after the partner
         context resolves) from `route-regular-dashboard` → partner chrome
         without reloading.
       - Clean up the classes when the user leaves the dashboard segment
         entirely. */
  useIsomorphicLayoutEffect(() => {
    document.body.classList.add('dashboard-page');
    return () => {
      document.body.classList.remove('dashboard-page');
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    const body = document.body;
    const isRegularDashboard = !isPartnerExperience;

    if (isRegularDashboard) {
      body.classList.add('route-regular-dashboard');
    } else {
      body.classList.remove('route-regular-dashboard');
    }

    if (isMarketAnalysisFullscreen) {
      body.classList.add('route-market-analysis');
    } else {
      body.classList.remove('route-market-analysis');
    }

    if (isEchoArticle) {
      body.classList.add('route-echo-article');
    } else {
      body.classList.remove('route-echo-article');
    }

    /* Unconditional tag for the whole authed segment, on BOTH html and body.
       .dashboard-main is centered at --app-shell-max, so on a viewport wider
       than that the gutters beside it are html/body, not the shell. Painting
       them from a real class rather than a :has() selector makes the canvas
       deterministic edge to edge (see layout.css). */
    body.classList.add('app-authed');
    document.documentElement.classList.add('app-authed');

    return () => {
      body.classList.remove('route-regular-dashboard');
      body.classList.remove('route-market-analysis');
      body.classList.remove('route-echo-article');
      body.classList.remove('app-authed');
      document.documentElement.classList.remove('app-authed');
    };
  }, [isPartnerExperience, isMarketAnalysisFullscreen, isEchoArticle]);

  return (
    <SettingsProvider>
      <ActiveTaskProvider>
        <CongressProvider>
          <PinnedCardsProvider>
            <BeginnerLevelProvider>
              <OrgThemeProvider>
                <DashboardShell
                  isPartnerExperience={isPartnerExperience}
                  isMarketAnalysisFullscreen={isMarketAnalysisFullscreen}
                  isSonarStage={isSonarStage}
                  isAuthenticated={isAuthenticated}
                >
                  {children}
                </DashboardShell>
              </OrgThemeProvider>
            </BeginnerLevelProvider>
          </PinnedCardsProvider>
        </CongressProvider>
      </ActiveTaskProvider>
    </SettingsProvider>
  );
}

/* The shell is split out so the providers above can wrap it without
   re-indenting the whole tree. */
function DashboardShell({
  isPartnerExperience,
  isMarketAnalysisFullscreen,
  isSonarStage,
  isAuthenticated,
  children,
}) {
  /* Nov 28 2026: Sonar Companion, mounted once for the authenticated segment (personal and
     organization workspaces alike) so it survives client-side navigation. The provider
     always wraps the shell (so auth resolving never remounts the page); it renders nothing
     for signed-out visitors on the public routes in this segment. */
  const shell = (
    <>
      <TutorialWalkthrough />
      <main
        className={`dashboard-main dashboard-main-content bg-app${
          isMarketAnalysisFullscreen || isSonarStage ? ' dashboard-main-content--fullscreen' : ''
        }`}
        id="main-content"
      >
        <div
          className={`dashboard-container${isPartnerExperience ? ' dashboard-container--partner-inset' : ''}`}
        >
          <DashboardTrialShell>
            {/* Temporary (Nov 28 2026): sample-data notice while FMP refuses the key. */}
            <BetaLockGate>{children}</BetaLockGate>
          </DashboardTrialShell>
        </div>
      </main>
      {/* The tab bar is authenticated navigation: every destination it offers
          (Dashboard, Trade, Community, Profile) requires a session. Two routes
          in this segment are public (the Echo hub and article pages), and the
          bar was rendering there for signed-out visitors. Gated on auth rather
          than on route so logged-in mobile keeps it everywhere, and gated in
          the tree rather than in CSS so it is absent from the DOM, not merely
          hidden. Signed-out visitors get PublicMobileCta from the root layout
          instead. */}
      {isAuthenticated ? <MobileBottomNav /> : null}
    </>
  );
  return (
    <ErrorBoundary>
      <SonarPageProvider>
        <SonarCompanionProvider enabled={Boolean(isAuthenticated)}>{shell}</SonarCompanionProvider>
      </SonarPageProvider>
    </ErrorBoundary>
  );
}
