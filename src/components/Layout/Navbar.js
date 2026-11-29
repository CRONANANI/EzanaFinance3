'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { EzanaNavLogo } from '@/components/brand/EzanaNavLogo';
import { useAuth } from '@/components/AuthProvider';
import { useOrg } from '@/contexts/OrgContext';
import { clearLocalAuth } from '@/lib/clear-auth';
import { NavNotifications } from '@/components/NavNotifications';
import GettingStartedChecklist from '@/components/onboarding/GettingStartedChecklist';
import { NavDial } from '@/components/Layout/NavDial';
import { MobileAuthNavDrawer } from '@/components/Layout/MobileAuthNavDrawer';
import { PublicNav } from '@/components/Layout/PublicNav';
import { useActivityTracker } from '@/hooks/useActivityTracker';
import { isBetaLockedRoute, hasBetaFullAccess } from '@/lib/beta-locked-routes';
import '@/components/ui/animated-nav.css';
import './nav-sonar-dark.css';
/* Nov 2026: one geometry for every nav icon button and badge (last, so it wins ties). */
import './nav-icons.css';

export function Navbar() {
  const pathname = usePathname();
  const { isAuthenticated, user, loading: authLoading } = useAuth();
  const hasFullBetaAccess = hasBetaFullAccess(user);
  const { isOrgUser } = useOrg();
  useActivityTracker();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const landingNavRef = useRef(null);

  // Echo-article nav: reading-progress fill node (width written straight to
  // the DOM — no re-render per scroll frame), plus the headline swap state.
  const echoProgressRef = useRef(null);
  const [echoNavTitle, setEchoNavTitle] = useState('');
  const [echoTitleInNav, setEchoTitleInNav] = useState(false);
  const isSettings = pathname?.startsWith('/settings');
  /* Oct 31: in-app Sonar paints a dark ground, so the app nav goes dark with
     it (nav-sonar-dark.css). */
  const isSonarRoute = pathname === '/sonar' || pathname?.startsWith('/sonar/');
  const isLanding = pathname === '/';
  const isPricing = pathname === '/pricing';
  const isAuthPage = pathname?.startsWith('/auth');
  const isHelpCenter = pathname?.startsWith('/help-center');
  const isPrivacyPolicy = pathname === '/privacy-policy';
  const isTermsOfService = pathname === '/terms-of-service' || pathname === '/copyright';
  const isAccessibility = pathname === '/accessibility';
  const isEzanaEcho = pathname?.startsWith('/ezana-echo');
  // Individual article pages only — the Echo index, archived, and author
  // pages keep the full landing nav. Mirrors isEchoArticle in
  // src/app/(dashboard)/layout.js.
  const isEchoArticlePage =
    !!pathname &&
    pathname.startsWith('/ezana-echo/') &&
    pathname !== '/ezana-echo/archived' &&
    !pathname.startsWith('/ezana-echo/author/');
  // /ezana-api is a public docs page reached from the Platform menu —
  // like /datasets and /pricing it must ALWAYS render the marketing navbar, so a
  // stale client session can never leak the authed app chrome (bell/checklist/
  // profile) onto it.
  const isEzanaApi = pathname?.startsWith('/ezana-api');
  // The public Organizations overview (Nov 29, 2026) is marketing, like /pricing.
  const isOrganizations = pathname === '/organizations';
  // Public marketing pages that ship their own self-contained chrome via
  // <MarketingPageShell> (its own header + "Back to home" / "Get started").
  // The global app navbar must NEVER render on top of these — otherwise a
  // visitor who still has a stale client session would see the logged-in app
  // navigation bar on a fully public page (e.g. /datasets reached from the
  // landing "View datasets"). Returning null here makes the nav decision
  // independent of any client-side session, exactly like /auth and /settings.
  const isMarketingShell =
    pathname?.startsWith('/datasets') || pathname?.startsWith('/brokerages-integrations');
  // Ezana Echo is a public reading destination reached from the landing page,
  // so it ALWAYS renders the marketing navbar — never the authed global
  // dashboard navbar. This guarantees a logged-out visitor can never see the
  // logged-in app chrome on Echo, and removes any dependency on a possibly
  // stale client-side session for the nav decision.
  // Public legal pages (privacy / terms / accessibility) always use the
  // marketing navbar — even for signed-in users — so reaching them from the
  // landing footer never surfaces the logged-in app chrome.
  const showLandingNav =
    isLanding ||
    isHelpCenter ||
    isPricing ||
    isPrivacyPolicy ||
    isTermsOfService ||
    isAccessibility ||
    isEzanaEcho ||
    isEzanaApi ||
    isOrganizations ||
    /* The app top nav (Dashboard, Research, Trading, Sonar, ...) is never
       rendered for an anonymous visitor, whatever the route: once the session
       has resolved with no user, public app routes get the marketing nav. */
    (!authLoading && !isAuthenticated);
  const isResearchActive =
    pathname?.includes('/inside-the-capitol') ||
    pathname?.includes('/company-research') ||
    pathname?.includes('/market-analysis') ||
    pathname?.includes('/for-the-quants') ||
    pathname?.includes('/betting-markets') ||
    pathname?.includes('/ezana-echo') ||
    // NOT /sonar: Sonar has its own nav pill, so the route lights that pill
    // alone. It is not in the Research dropdown either (Oct 29), so the
    // Research trigger never reads active on /sonar.
    pathname?.includes('/alternative-markets') ||
    pathname?.includes('/centaur-intelligence') ||
    pathname?.includes('/kairos-signal');

  const isTradingActive = pathname?.includes('/trading') || pathname?.includes('/org-trading');

  const handleLogout = () => {
    // Clear LOCAL auth state unconditionally (scope:'local' + purge the stored
    // token) so a hung/failed network sign-out can't leave a stale session that
    // re-hydrates the authed navbar on the next load.
    clearLocalAuth();
    // Authoritative server sign-out: clears the session cookie on the response
    // and redirects to the login chooser (/auth/login). Doing it server-side
    // means a failed/hung client signOut can't leave the user half-logged-in.
    // Covers regular users AND university orgs (both render this global Navbar).
    window.location.href = '/api/auth/signout';
  };

  const userNavItems = [
    // Org (university) users get the Team Hub dropdown as their leftmost item
    // (it replaces Dashboard and sits to the left of Research). Regular users
    // get the standard Dashboard item.
    ...(isOrgUser
      ? [
          // Team Hub stays reachable as a direct nav link; the dropdown menu was
          // removed (D1). Council Trading / Pitch Pipeline / Pitch Archive are
          // reached from the Team Hub home Command Center + in-page links.
          {
            id: 5,
            title: 'Team Hub',
            description: 'Your council',
            url: '/org-team-hub',
            icon: 'bi-building',
            isActive: pathname?.includes('/org-team-hub') || pathname?.includes('/org-trading'),
            variant: 'purple',
          },
        ]
      : [
          {
            id: 1,
            title: 'Dashboard',
            description: 'Your overview',
            url: '/home-dashboard',
            icon: 'bi-speedometer2',
            isActive: pathname?.includes('home-dashboard'),
          },
        ]),
    {
      id: 2,
      title: 'Research',
      url: '#',
      icon: 'bi-search',
      dropdown: true,
      isActive: isResearchActive,
      items: [
        {
          id: 22,
          title: 'US Equities',
          short: 'Equities',
          description: 'Stock analysis + portfolio modeling',
          url: '/company-research',
          icon: 'bi-bar-chart-line',
        },
        {
          id: 23,
          title: 'Global Market Analysis',
          short: 'Global',
          description: 'Worldwide sector trends',
          url: '/market-analysis',
          icon: 'bi-graph-up-arrow',
        },
        {
          id: 26,
          title: 'Ezana Echo',
          short: 'Echo',
          description: 'Articles & insights',
          url: '/ezana-echo',
          icon: 'bi-newspaper',
        },
        {
          id: 27,
          title: 'Alternative Markets',
          short: 'Alt Markets',
          description: 'Crypto & commodities',
          url: '/alternative-markets',
          icon: 'bi-globe2',
        },
        {
          id: 30,
          title: 'Real Estate Marketplace',
          short: 'Real Estate',
          description: 'Fractional property investments',
          url: '/real-estate',
          icon: 'bi-houses',
          variant: 'gold',
        },
        {
          id: 28,
          title: 'Centaur Intelligence',
          short: 'Centaur',
          description: 'AI research assistant',
          url: '/centaur-intelligence',
          icon: 'bi-stars',
          variant: 'gold',
        },
        {
          id: 29,
          title: 'Kairos Signal',
          short: 'Kairos',
          description: 'Weather & alternative macro data',
          url: '/kairos-signal',
          icon: 'bi-cloud-sun-fill',
          variant: 'gold',
        },
        {
          id: 25,
          title: 'Betting Markets',
          short: 'Betting',
          description: 'Odds, predictions & EV models',
          url: '/betting-markets',
          icon: 'bi-bullseye',
          variant: 'gold',
        },
        {
          id: 24,
          title: 'Quant Lab',
          description: 'Strategies, backtests & research',
          url: '/for-the-quants',
          icon: 'bi-calculator',
          variant: 'gold',
        },
        {
          id: 21,
          title: 'Inside The Capitol',
          short: 'Capitol',
          description: 'Congressional trading',
          url: '/inside-the-capitol',
          icon: 'bi-building',
          variant: 'gold',
        },
      ],
    },
    {
      id: 3,
      title: 'Trading',
      url: '/trading',
      icon: 'bi-graph-up-arrow',
      dropdown: true,
      isActive: isTradingActive,
      items: [
        {
          id: 31,
          title: 'Brokerage Account',
          short: 'Brokerage',
          description: 'Real-money trading account',
          url: '/trading',
          icon: 'bi-bank',
        },
        {
          id: 32,
          title: 'Mock Portfolio',
          short: 'Mock',
          description: '$100K paper trading account',
          url: '/trading/mock',
          icon: 'bi-controller',
        },
        // Council Trading moved to the Team Hub dropdown for org users.
      ],
    },
    {
      // Sonar — the intelligence surface. Rendered as a green pill (variant
      // 'sonar') so it stands out between Trading and Watchlist. Direct link.
      id: 7,
      title: 'Sonar',
      description: 'Ask a research question',
      url: '/sonar',
      icon: 'bi-broadcast',
      isActive: pathname?.includes('/sonar'),
      variant: 'sonar',
    },
    {
      id: 4,
      title: 'Watchlist',
      description: 'Stocks you track',
      url: '/watchlist',
      icon: 'bi-bookmark',
      isActive: pathname?.includes('/watchlist'),
    },
    // Team Hub (org users) lives at the front of the nav. Community sits
    // here for everyone: council members get their council's community.
    {
      id: 5,
      title: 'Community',
      description: 'Discussions',
      url: '/community',
      icon: 'bi-people',
      isActive: pathname?.includes('/community'),
    },
    {
      id: 6,
      title: 'Learning Center',
      short: 'Learning',
      description: 'Courses',
      url: '/learning-center',
      icon: 'bi-mortarboard',
      isActive: pathname?.includes('/learning-center'),
    },
  ];

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!showLandingNav) return undefined;
    const el = landingNavRef.current;
    if (!el) return undefined;
    const onScroll = () => {
      el.classList.toggle('scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [showLandingNav, pathname]);

  // Mobile sheet: lock the page behind it so the background does not scroll
  // under the overlay, and always restore on close/unmount. A class rather
  // than an inline style so nothing else's overflow value gets clobbered.
  // Scoped to the open window only, so it can never leave a lingering
  // overflow on an ancestor of the sticky nav.
  useEffect(() => {
    if (!mobileMenuOpen || typeof document === 'undefined') return undefined;
    document.body.classList.add('nav-mobile-open');
    return () => document.body.classList.remove('nav-mobile-open');
  }, [mobileMenuOpen]);

  // While the mobile sheet is open the page behind it does not scroll, and
  // Escape closes it.
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      root.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  // Echo-article reading progress: rAF-throttled scroll listener writes the
  // fill width straight to the node. Deterministic (no Math.random); the fill
  // has no CSS transition — it simply tracks scroll position. Mounted only on
  // article pages. NOTE: this and the effect below must stay ABOVE the early
  // returns so React's hook order is stable on every render.
  useEffect(() => {
    if (!isEchoArticlePage || typeof window === 'undefined') return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = echoProgressRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      el.style.width = `${pct}%`;
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [isEchoArticlePage, pathname]);

  // Nav center swap: read the article headline from the on-page <h1> and show
  // it in the nav center once the reader scrolls past the headline. The h1
  // may mount after the navbar hydrates, so poll briefly via rAF until it
  // exists, then observe it. Resets on route change.
  useEffect(() => {
    if (!isEchoArticlePage || typeof window === 'undefined') return undefined;
    setEchoNavTitle('');
    setEchoTitleInNav(false);
    let raf = 0;
    let tries = 0;
    let observer = null;
    const attach = () => {
      const h1 = document.querySelector('.echo-title');
      if (!h1) {
        tries += 1;
        if (tries < 120) raf = window.requestAnimationFrame(attach);
        return;
      }
      const raw = (h1.textContent || '').trim();
      // Shortened nav headline: Echo titles are usually "Kicker: elaboration",
      // so prefer the pre-colon kicker when it's substantial; otherwise trim
      // to ~52 chars at a word boundary with an ellipsis.
      const kicker = raw.split(':')[0].trim();
      let short = kicker.length >= 12 ? kicker : raw;
      if (short.length > 52) {
        short = `${short.slice(0, 52).replace(/\s+\S*$/, '')}…`;
      }
      setEchoNavTitle(short);
      observer = new IntersectionObserver(
        ([entry]) => setEchoTitleInNav(!entry.isIntersecting && entry.boundingClientRect.top < 0),
        { rootMargin: '-64px 0px 0px 0px' },
      );
      observer.observe(h1);
    };
    raf = window.requestAnimationFrame(attach);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (observer) observer.disconnect();
    };
  }, [isEchoArticlePage, pathname]);

  if (isAuthPage || isSettings || isMarketingShell) return null;

  // Individual Echo article pages get minimal reading chrome: logo top-left
  // (links home), Login + Become a Partner top-right — no marketing menu, no
  // hamburger. Public and session-independent for the same reasons as the
  // Echo landing-nav rule above.
  if (isEchoArticlePage) {
    const showNavTitle = echoTitleInNav && Boolean(echoNavTitle);
    return (
      <nav className="navbar navbar-sticky navbar--echo-article">
        {/* Reading progress — the very first element, pinned to the top edge
            of the page; the logo/auth row sits below it. */}
        <div className="nav-echo-progress" aria-hidden="true">
          <div ref={echoProgressRef} className="nav-echo-progress-fill" />
        </div>
        <div className="nav-container nav-container-centered nav-container-echo nav-container--echo-article">
          <Link href="/" className="logo nav-brand nav-home-btn" title="Ezana Finance">
            <EzanaNavLogo />
          </Link>
          {/* Center element: Echo wordmark at the top of the page, crossfading
              to the article headline once the reader scrolls past the <h1>. */}
          <div className="nav-echo-center">
            <Link
              href="/ezana-echo"
              className={`nav-echo-wordmark${showNavTitle ? ' nav-echo-swap-out' : ''}`}
              title="Ezana Echo"
              tabIndex={showNavTitle ? -1 : 0}
            >
              Ezana <span>Echo</span>
            </Link>
            <span
              className={`nav-echo-title${showNavTitle ? ' nav-echo-swap-in' : ''}`}
              aria-hidden={!showNavTitle}
            >
              {echoNavTitle}
            </span>
          </div>
          {/* Nov 20, 2026: no Login / Become a Partner on article pages; the
              reading nav is the logo and the centred wordmark/title only. */}
          {/* Nov 25, 2026: right-hand slot for super-admin article actions
              (Archive / Republish), filled by EchoArticleClient through a
              portal. Empty, and so invisible, for every other reader. */}
          <div id="echo-nav-actions" className="nav-echo-actions" />
        </div>
      </nav>
    );
  }

  /* Nov 21, 2026: /pricing shows only the Ezana logo, centred (no menu,
     no Login or Become a Partner). */
  if (isPricing) {
    return (
      <nav className="navbar navbar-sticky navbar--pricing">
        <div className="nav-container nav-container-centered nav-container--logo-only">
          <Link href="/" className="logo nav-brand nav-home-btn" title="Ezana Finance">
            <EzanaNavLogo priority />
          </Link>
        </div>
      </nav>
    );
  }

  /* Nov 29, 2026: the public header (Platform, Sonar, Quant Lab,
     Organizations, Pricing; Log in and Get started) lives in PublicNav and
     renders from src/lib/public-nav.js. */
  if (showLandingNav) {
    return (
      <PublicNav
        navRef={landingNavRef}
        pathname={pathname}
        isAuthenticated={isAuthenticated}
        logoPriority={isLanding}
      />
    );
  }

  return (
    <nav
      className={`main-nav${isSonarRoute ? ' main-nav--sonar' : ''}`}
      id="mainNav"
      data-tutorial="main-nav"
    >
      <div className="nav-container">
        {/* ── LEFT ZONE: bell + checklist ── */}
        <div className="nav-left-zone">
          <div className="nn-wrapper">
            <NavNotifications />
          </div>
          {isAuthenticated && <GettingStartedChecklist />}
        </div>

        {/* ── CENTRE: the Ezana mark. It opens the navigation dial, whose hub
            is the same mark; the section buttons that used to sit here
            (Dashboard, Research, Trading, Sonar, Watchlist, Community,
            Learning Center) are its wedges. ── */}
        <NavDial
          items={userNavItems}
          pathname={pathname}
          homeHref="/home"
          hasFullBetaAccess={hasFullBetaAccess}
          sonar={isSonarRoute}
        />

        {/* ── RIGHT ZONE: profile + gear + logout (desktop) | hamburger (mobile) ── */}
        <div className="nav-actions">
          {user?.id && (
            <Link
              href={`/profile/${user.id}`}
              className="nav-action-tap nav-action-tap--desktop-only"
              title="My profile"
              aria-label="My profile"
            >
              <span className="nav-action-inner nav-profile-icon">
                <i className="bi bi-person-circle" aria-hidden="true" />
              </span>
            </Link>
          )}
          <Link
            href="/settings"
            className="nav-action-tap nav-action-tap--desktop-only"
            title="Settings"
            aria-label="Settings"
          >
            <span className="nav-action-inner nav-settings-gear">
              <i className="bi bi-gear-fill" aria-hidden="true" />
            </span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="nav-action-tap nav-action-tap--desktop-only"
            title="Log out"
            aria-label="Log out"
          >
            <span className="nav-action-inner nav-logout-btn">
              <i className="bi bi-box-arrow-right" aria-hidden="true" />
            </span>
          </button>

          <button
            className="mobile-hamburger"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            type="button"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            <i className={`bi ${mobileMenuOpen ? 'bi-x-lg' : 'bi-list'}`} />
          </button>
        </div>

        <MobileAuthNavDrawer
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          isOrgUser={isOrgUser}
          onLogout={handleLogout}
        />
      </div>
    </nav>
  );
}
