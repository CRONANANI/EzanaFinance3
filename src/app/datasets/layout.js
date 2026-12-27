'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth-context';
import { SonarPageProvider } from '@/components/sonar/companion/SonarCompanionContext';
import { MarketingPageShell } from '@/components/marketing/MarketingPageShell';
import { DatasetsSubnav } from '@/components/marketing/DatasetsSubnav';
import { DatasetComingSoon } from '@/components/marketing/DatasetComingSoon';
import DatasetChrome from '@/components/datasets/DatasetChrome';
import DatasetPageFooter from '@/components/datasets/DatasetPageFooter';
import { TickerSlotProvider } from '@/components/datasets/ticker-slot';
import { HUB_SLUGS } from '@/lib/datasets/hubs';
import '../marketing-explore.css';
import './dataset-type.css';
import './ds-cards.css';
import './ds-canvas.css';
import './ds-align.css';
/* Nov 22: the pricing page's fonts on every dataset page (words sans, figures mono). */
import './ds-fonts.css';

// Datasets taken offline pending completion — the taxonomy marks them
// live:false (so nav renders them "Soon"); this gate stops direct-URL access.
// Reversal: remove the path here AND flip live:true in taxonomy.js.
const COMING_SOON_ROUTES = new Set([]);

// Routes that opt OUT of the marketing shell + old DatasetsSubnav pill rows.
// The Government Contracts redesign (Option 1b) renders its own four-category
// dropdown bar and centered header, so it must not inherit the "Back to home /
// Get started" marketing bar or the old sub-tab rows (that produced 3 stacked
// navs). The global app nav still wraps everything at the root layout.
const STANDALONE_ROUTES = new Set([
  '/datasets',
  // Politician Tracker: House + Senate disclosures on one page. Member
  // profiles are its side panel (?member=), not routes of their own.
  '/datasets/politician-tracker',
  '/datasets/campaignfinancerecords',
  '/datasets/government/contracts',
  '/datasets/government/lobbying',
  '/datasets/committees',
  '/datasets/insider',
  '/datasets/executive-compensation',
  '/datasets/etf-holdings',
  '/datasets/political',
  // DatasetDashboard now draws its own full-bleed CategoryBar + ticker (and the
  // bespoke page clients draw the same chrome), so these opt out of the
  // marketing shell too — no "Back to home" bar, no old pill row, matching the
  // Government Contracts page.
  '/datasets/institutional',
  '/datasets/whale-moves',
  '/datasets/alternative',
  '/datasets/global',
  '/datasets/oecd-macro',
  '/datasets/prediction-markets',
  // Dataset pages of their own (they used to point at their hubs).
  '/datasets/crowd-forecasts',
  '/datasets/world-bank',
  '/datasets/geopolitical-risk',
  '/datasets/sanctions',
  '/datasets/conflict',
  // Eyes Above: the four open-data datasets.
  '/datasets/supply-chain',
  '/datasets/commercial-real-estate',
  '/datasets/patents',
  '/datasets/night-lights',
  // Datasets whose source is not connected yet (DatasetPreviewPage): admin and
  // demo accounts see labelled sample content, everyone else an empty state.
  '/datasets/legislation',
  '/datasets/lawsuits',
  '/datasets/enforcement',
  '/datasets/agency-rulings',
  '/datasets/community-signals',
  '/datasets/retail-sentiment',
  // The seven dimension hubs (src/lib/datasets/hubs.js).
  ...Object.values(HUB_SLUGS).map((slug) => `/datasets/${slug}`),
]);

/* Every /datasets route renders inside one wrapper that carries the nav
   theme for the dataset chrome (category-bar.css reads the attribute), so
   the white nav ink is scoped to dataset pages and nothing else. The
   overview adds ds-shell--search, which hands the page's green ground to the
   wrapper so the nav and the page share one surface (sonar.css). */
/* Dec 27 2026: the Sonar Companion on dataset pages, for members only. Its code loads after
   sign-in is known, beside the page, so signed-out visitors download none of it. */
const SonarCompanion = dynamic(
  () =>
    import('@/components/sonar/companion/SonarCompanionProvider').then(
      (m) => m.SonarCompanionProvider,
    ),
  { ssr: false, loading: () => null },
);

function Shell({ pathname, children }) {
  const { isAuthenticated } = useAuth();
  return (
    <div
      className={`ds-shell${pathname === '/datasets' ? ' ds-shell--search' : ''}`}
      data-nav-theme="datasets"
    >
      <SonarPageProvider>
        {children}
        {isAuthenticated ? <SonarCompanion enabled /> : null}
      </SonarPageProvider>
    </div>
  );
}

export default function DatasetsLayout({ children }) {
  const pathname = usePathname();

  // Coming-soon gate must run BEFORE the STANDALONE early-return, or gated
  // routes (several are in STANDALONE_ROUTES) would still render their page.
  if (COMING_SOON_ROUTES.has(pathname)) {
    return (
      <Shell pathname={pathname}>
        <MarketingPageShell>
          <DatasetComingSoon pathname={pathname} />
        </MarketingPageShell>
      </Shell>
    );
  }

  /* The green chrome — the bar AND the ticker — is drawn HERE, above the page,
     rather than by each page inside its own container: the containers clip
     overflow, so the bar's full-bleed negative margins were cut at the content
     column. The ticker joined it for the same reason; pages publish their items
     through TickerSlotProvider instead of rendering the strip themselves. */
  if (STANDALONE_ROUTES.has(pathname)) {
    return (
      <Shell pathname={pathname}>
        <TickerSlotProvider>
          <DatasetChrome />
          {children}
          <DatasetPageFooter />
        </TickerSlotProvider>
      </Shell>
    );
  }

  return (
    <Shell pathname={pathname}>
      <MarketingPageShell>
        <DatasetsSubnav />
        {children}
        <DatasetPageFooter />
      </MarketingPageShell>
    </Shell>
  );
}
