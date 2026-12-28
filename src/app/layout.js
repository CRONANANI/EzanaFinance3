import 'bootstrap-icons/font/bootstrap-icons.css';
import './fonts.css';
import './globals.css';
// After globals.css on purpose: it has to land after Tailwind Preflight.
import './app-typography.css';
import '@/styles/ez-dropdown.css';
import '@/styles/context-menu.css';
import '@/styles/charts-glow.css';
/* Nov 30 2026: every button in the affectUI clean style (look only, never size or font). */
import '@/styles/affect-buttons.css';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { AppContextProvider } from '@/contexts/AppContext';
import { CONTEXT_HEADER } from '@/lib/app-context/core';
import { validateEnv } from '@/lib/env';

validateEnv();
import { ThemeProvider } from '@/components/ThemeProvider';
import { AuthProvider } from '@/components/AuthProvider';
import { ProGateProvider } from '@/components/upgrade/ProGateContext';
import { PartnerProvider } from '@/contexts/PartnerContext';
import { OrgProvider } from '@/contexts/OrgContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ConditionalNavbar } from '@/components/Layout/ConditionalNavbar';
import { NavErrorBoundary } from '@/components/Layout/NavErrorBoundary';
import { PublicMobileCta } from '@/components/public/PublicMobileCta';
import { PartnerChromeEffects } from '@/components/partner/PartnerChromeEffects';
import NativeBridge from '@/components/native/NativeBridge';
import LegalModalHost from '@/components/legal/LegalModalHost';
import { getServerTheme } from '@/lib/user-preferences/server';
import { resolveRouteShellClasses } from '@/lib/route-shell';
import { BRAND, BRAND_COPY, brandJsonLd } from '@/lib/brand';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { MetaPixel } from '@/components/analytics/MetaPixel';

/* Force dynamic rendering on every route. The root layout reads `cookies()`
   (inside getServerTheme) and the forwarded `x-pathname` header, both of
   which are per-request — so caching the layout/HTML would ship stale theme
   classes to logged-in users on Home / Dashboard (the exact split-theme
   flash this fix is eliminating). Explicit opt-out keeps the intent
   obvious and prevents a future `export const` elsewhere from flipping
   any route back to static. */
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://ezana.world';

/* A malformed NEXT_PUBLIC_SITE_URL (CI stubs, a typo in Vercel) must not
   crash every page at build time: fall back to the canonical origin. */
function safeUrl(value, fallback) {
  try {
    return new URL(value);
  } catch {
    return new URL(fallback);
  }
}

/* The link-preview card every page inherits when it is shared by text
   message or on social media: 1200x630, the Walia ibex alone (no text),
   centred and sized so apps that crop to a square (WhatsApp, some SMS
   clients) still show the whole animal. Without this, apps fell back to the
   square transparent icon and cut it off. Config-based on purpose (not an
   opengraph-image file): a page that sets its own openGraph, like an Echo
   article with its hero image, replaces this whole object, so its own image
   wins. Pages that set only a title keep this card, and apps take the
   headline from that page's <title>. */
const SHARE_IMAGE = {
  url: '/og/ezana-share.png',
  width: 1200,
  height: 630,
  alt: 'Ezana Finance, the Walia ibex mark',
};

/* Search (Nov 23, 2026 positioning): the home page is a client component, so this
   default title IS the home page's title. It names Ezana Finance by its purpose,
   AI-powered financial intelligence and research; the datasets (congressional trades,
   13F holdings, contracts) are described on the pages that serve them. og:site_name and
   applicationName stay the bare brand word "Ezana", which ties that one-word query to
   this site. Copy lives in BRAND_COPY (src/lib/brand.js). */
const BASE_METADATA = {
  metadataBase: safeUrl(SITE_URL, 'https://ezana.world'),
  title: BRAND_COPY.homeTitle,
  applicationName: BRAND.name,
  description: BRAND_COPY.short,
  openGraph: {
    siteName: BRAND.name,
    type: 'website',
    locale: 'en_US',
    images: [SHARE_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@EzanaWorld',
    images: [SHARE_IMAGE.url],
  },
  // Google Search Console HTML-tag verification, only when the token is set.
  // (A Domain property verified by DNS TXT record does not need this.)
  ...(process.env.GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }
    : {}),
  // Favicon + apple-touch icon are served by Next's file conventions from
  // src/app/favicon.ico, src/app/icon.png and src/app/apple-icon.png (the Walia
  // ibex mark). No explicit `icons` here so those files are the single source
  // of truth.
};

/* Every page gets a self-referencing canonical (path only, query dropped), so
   ?member=, ?q=, ?w= and tracking parameters never split one page into many
   in Google's index. A page that sets its own `alternates` (Echo articles)
   replaces this. The path comes from the x-pathname header the middleware
   forwards; the layout is already dynamic, so reading it costs nothing. */
export async function generateMetadata() {
  const path = ((await headers()).get('x-pathname') || '/').split('?')[0] || '/';
  /* The home page's social card names it explicitly. Other pages keep the card without
     a title, so link previews take each page's own <title> rather than the home page's. */
  if (path === '/') {
    return {
      ...BASE_METADATA,
      alternates: { canonical: path },
      openGraph: {
        ...BASE_METADATA.openGraph,
        url: '/',
        title: BRAND_COPY.homeTitle,
        description: BRAND_COPY.short,
      },
      twitter: {
        ...BASE_METADATA.twitter,
        title: BRAND_COPY.homeTitle,
        description: BRAND_COPY.short,
      },
    };
  }
  return { ...BASE_METADATA, alternates: { canonical: path } };
}

export default async function RootLayout({ children }) {
  /* Resolve the user's theme server-side so the correct class is part of the
     SSR HTML *before* the browser paints. This prevents the split-theme
     flash on first load / login where the nav rendered dark while the
     main content rendered light. */
  const initialTheme = await getServerTheme();
  const isDark = initialTheme === 'dark';
  /* Defense-in-depth: this value is interpolated into an inline <script> below,
     so collapse it to a known-safe literal ('dark' | 'light') to make script
     injection impossible even if getServerTheme ever returns untrusted data. */
  const safeInitialTheme = initialTheme === 'dark' ? 'dark' : 'light';

  /* Read the request pathname forwarded by middleware so we can pre-apply
     route-scoped body classes (`dashboard-page`, `route-regular-dashboard`,
     `route-market-analysis`). Historically these were set by a useEffect
     inside the dashboard layout, which meant the first paint was missing
     them — the root cause of the "nav dark, content light" split that
     resolved only after client-side navigation to another dashboard
     route. Setting them in SSR eliminates that race. */
  const pathname = (await headers()).get('x-pathname') ?? '';
  /* Verified by the middleware, so the right shell is in the first paint. */
  const appContext = (await headers()).get(CONTEXT_HEADER) || null;
  const routeShellClasses = resolveRouteShellClasses(pathname, appContext);
  // Per-request CSP nonce (set by middleware) so our inline <script>s are allowed
  // without script-src 'unsafe-inline'. Undefined when absent (e.g. static export).
  const nonce = (await headers()).get('x-nonce') || undefined;

  /* Public marketing routes (/, /pricing, /help-center, /datasets,
     /brokerages-integrations, /ezana-api, /ezana-echo) render LIGHT by spec
     regardless of the user's stored theme preference — match the blocking
     inline script below so the SSR class agrees with the first-paint class
     (no dark flash). */
  const isMarketingLightRoute =
    pathname === '/' ||
    pathname === '' ||
    pathname.startsWith('/pricing') ||
    pathname.startsWith('/help-center') ||
    pathname.startsWith('/brokerages-integrations') ||
    pathname.startsWith('/datasets') ||
    pathname.startsWith('/ezana-api') ||
    pathname.startsWith('/ezana-echo') ||
    pathname === '/privacy-policy' ||
    pathname === '/terms-of-service' ||
    pathname === '/copyright' ||
    pathname === '/accessibility';
  /* Dec 15, 2026: Echo articles are white like the rest of /ezana-echo (the
     marketing-light rule covers them); they were brand-locked dark from Nov 20. */
  const effectiveIsDark = isDark && !isMarketingLightRoute;

  const bodyClassName = ['app-body', effectiveIsDark ? null : 'light-mode', ...routeShellClasses]
    .filter(Boolean)
    .join(' ');

  const htmlClassName = effectiveIsDark ? 'dark' : 'light-mode';
  const htmlStyle = effectiveIsDark
    ? { backgroundColor: '#0a0e13', colorScheme: 'light' }
    : { backgroundColor: '#ffffff', colorScheme: 'light' };

  return (
    <html lang="en" className={htmlClassName} style={htmlStyle} suppressHydrationWarning>
      <head>
        {/* Blocking theme script — must be first, prevents theme flash.

            Priority: server-resolved initialTheme > ezana.theme cookie.

            WHY NOT COOKIE-FIRST ANYMORE:
            When a logged-in user has a *stale* ezana.theme cookie (e.g. a
            cookie from a previous anonymous browsing session), putting the
            cookie first caused a three-way split on first paint:
              - server rendered html.light-mode + body.light-mode
              - blocking script stripped light-mode because cookie=dark
              - nav + body background then resolved to the DARK token while
                inner cards were already committed to their light styling
            …i.e. the "black frame around light content" bug on Home,
            Dashboard, and Messages after fresh login.

            The server already does the right fallback chain
            (profiles.user_settings.theme → cookie → 'light') inside
            getServerTheme(), so initialTheme is the authoritative value.
            We keep the cookie as a secondary signal only — ThemeProvider
            re-writes it on mount so it can never drift again. */}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `
        (function() {
          try {
            var serverTheme = '${safeInitialTheme}';
            var theme = (serverTheme === 'dark' || serverTheme === 'light') ? serverTheme : null;
            if (!theme) {
              var cookieMatch = document.cookie.match(/(?:^|;\\s*)ezana\\.theme=([^;]+)/);
              var cookieTheme = cookieMatch ? cookieMatch[1] : null;
              theme = (cookieTheme === 'dark' || cookieTheme === 'light') ? cookieTheme : 'light';
            }
            /* Public marketing routes are LIGHT-mode only, force light
               before paint so the navbar/page don't briefly flash dark.
               Matches isMarketingBrandLockedLightPath in ThemeProvider and
               the SSR class in this layout. */
            var marketingLightRoutes = ['/', '/pricing', '/help-center', '/brokerages-integrations', '/datasets', '/ezana-api', '/ezana-echo', '/privacy-policy', '/terms-of-service', '/copyright', '/accessibility'];
            try {
              var path = window.location.pathname || '/';
              /* Echo, home and articles, is light like the rest of this list (Dec 15). */
              for (var i = 0; i < marketingLightRoutes.length; i++) {
                var r = marketingLightRoutes[i];
                if (path === r || (r !== '/' && path.indexOf(r) === 0)) {
                  theme = 'light';
                  break;
                }
              }
            } catch (e) { /* ignore */ }
            var root = document.documentElement;
            var body = document.body;
            root.style.colorScheme = 'light';
            if (theme === 'dark') {
              root.classList.add('dark');
              root.classList.remove('light-mode');
              root.style.backgroundColor = '#0a0e13';
              if (body) {
                body.classList.remove('light-mode');
                body.style.backgroundColor = '#0a0e13';
              }
            } else {
              root.classList.add('light-mode');
              root.classList.remove('dark');
              root.style.backgroundColor = '#ffffff';
              if (body) {
                body.classList.add('light-mode');
                body.style.backgroundColor = '#ffffff';
              }
            }
          } catch (e) {
            document.documentElement.classList.add('light-mode');
            document.documentElement.style.backgroundColor = '#ffffff';
            document.documentElement.style.colorScheme = 'light';
          }
        })();
      `,
          }}
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Organization + WebSite structured data: tells Google that "Ezana"
            is this company and this site, and supplies the site name shown
            above every search result. Data block, not executed, so no nonce. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(brandJsonLd()).replace(/</g, '\\u003c'),
          }}
        />
        {/* Fonts and icons are self-hosted (src/app/fonts.css, generated by
            scripts/build-fonts.mjs, and the bootstrap-icons package), so a page
            load sends no visitor IP to a third-party font host. Same families
            and full weight and italic ranges as the old Google Fonts link
            (next/font is not used because it subset the weights). The two
            faces almost every page paints first are preloaded. */}
        <link
          rel="preload"
          href="/fonts/site/plus-jakarta-sans-latin-wght-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/site/jetbrains-mono-latin-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className={bodyClassName} suppressHydrationWarning>
        <a href="#main-content" className="skip-to-content">
          Skip to content
        </a>
        {/* Glow filter for chart lines in dark mode (Nov 19, 2026), defined
            once for the whole app. charts-glow.css applies it to Recharts
            lines and areas, and to any custom line marked .ez-glow-line. The
            blurred copy sits under the crisp line, in the line's own colour. */}
        <svg width="0" height="0" aria-hidden="true" focusable="false" className="ez-glow-defs">
          <defs>
            <filter id="ez-line-glow" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
        </svg>
        {/* Six providers that used to live here now wrap the (dashboard)
            segment instead: Settings, ActiveTask, Congress, PinnedCards,
            BeginnerLevel and OrgTheme. Every one of them had zero consumers
            outside that segment, and keeping them here meant marketing and
            auth traffic downloaded and mounted dashboard state to render a
            sign-in form. The six that remain are genuinely global: Theme and
            Auth are needed everywhere, ProGate and Toast are reached from
            shared components, and Partner and Org are read by /settings,
            which sits outside (dashboard). See docs/perf/PERFORMANCE_MAP.md. */}
        <ThemeProvider initialTheme={initialTheme}>
          <AuthProvider>
            <AppContextProvider initial={appContext}>
              <ProGateProvider>
                <PartnerProvider>
                  <OrgProvider>
                    <ToastProvider>
                      <Suspense fallback={<nav className="main-nav" style={{ minHeight: 64 }} />}>
                        {/* A nav crash costs the nav, not the application. */}
                        <NavErrorBoundary>
                          <ConditionalNavbar />
                        </NavErrorBoundary>
                      </Suspense>
                      <PartnerChromeEffects />
                      {/* iOS and Android apps only; renders nothing on the web. */}
                      <NativeBridge />
                      {children}
                      {/* Public-only, phones only, self-gating: see
                        PublicMobileCta for the visibility rules. */}
                      <PublicMobileCta />
                      {/* Terms and Privacy links open as popups (LegalModal). */}
                      <Suspense fallback={null}>
                        <LegalModalHost />
                      </Suspense>
                    </ToastProvider>
                  </OrgProvider>
                </PartnerProvider>
              </ProGateProvider>
            </AppContextProvider>
          </AuthProvider>
        </ThemeProvider>
        {/* Real-user Core Web Vitals per route (Vercel Speed Insights). */}
        <SpeedInsights />
        {/* Meta Pixel: loads only after marketing-cookie consent. */}
        <MetaPixel />
      </body>
    </html>
  );
}
