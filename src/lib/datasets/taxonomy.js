/**
 * DATASET_TAXONOMY — the SINGLE source of truth for Ezana's dataset categories.
 *
 * These are the SAME seven dimensions the landing-page orbital map
 * (ResourcesSection / PersonalizationRadar) shows — the ids and labels are
 * identical and must not drift. Every consumer imports from here:
 *   - components/landing/ResourcesSection.js  (orbital card + radar sources)
 *   - components/landing/PersonalizationRadar.jsx (7 axes)
 *   - components/datasets/CategoryBar.jsx     (in-page 7-trigger bar)
 *   - components/Layout/Navbar.js             (top-nav Datasets mega-menu)
 *   - app/datasets/DatasetsOverviewClient.jsx (signal map: 7 arcs/colors)
 *
 * Each dimension folds in the datasets from the OLD four nav buckets so nothing
 * is lost (see the per-item comments). Every dataset lives in exactly ONE
 * dimension — no duplication.
 *
 * `live`:
 *   true  — a real dataset PAGE backs this item (reachable, real product).
 *   false — roadmap / marketing-ahead-of-build (mostly the orbital alt-data
 *           sources: satellite, web traffic, GDELT, …). Shown as "soon", never
 *           presented as live data. Roadmap items route to the dimension's
 *           nearest page or the /datasets overview.
 *
 * Colors are theme tokens only (7-colour palette from the branding guide):
 *   Capitol Watch --emerald · Titans Shadow --info · Eyes Above --cyan ·
 *   Consumer Whispers --orange · The Hive --pink ·
 *   Global Empire Lighthouse --indigo · Regulatory Winds --amber.
 *
 * `biIcon` is the dimension's Bootstrap icon, the single source for every nav
 * that shows the seven dimensions (landing Datasets menu, the /datasets
 * CategoryBar triggers and panels, the mobile drawer). It replaced two
 * duplicated per-component Lucide maps.
 */

export const DATASET_TAXONOMY = [
  {
    id: 'capitol',
    label: 'Capitol Watch',
    color: 'var(--emerald)',
    biIcon: 'bi-bank',
    corner: 'CAPITOL WATCH',
    tagline: "Follow your politicians' investment activity",
    blurb:
      'Congressional trading, committee power, campaign money, lobbying, and the federal contracts that political influence moves.',
    items: [
      // orbital sources
      {
        label: 'Politician Tracker',
        description:
          'House and Senate member trades and holdings disclosed under the STOCK Act, on one page',
        href: '/datasets/politician-tracker',
        live: true,
        source:
          'House Clerk disclosures (disclosures-clerk.house.gov) · Senate Office of Public Records (efdsearch.senate.gov)',
        sourceType: 'gov',
      },
      {
        label: 'Campaign Finance Records',
        description: 'Federal Election Commission contribution and spending data',
        href: '/datasets/campaignfinancerecords',
        live: true,
        source: 'FEC API (api.open.fec.gov)',
        sourceType: 'gov',
      },
      {
        label: 'Lobbying Activity',
        description: 'Lobbying Disclosure Act filings tracking influence efforts',
        href: '/datasets/government/lobbying',
        live: true,
        source: 'Senate LDA API (lda.gov)',
        sourceType: 'gov',
      },
      // folded in from the old nav buckets
      {
        label: 'Government Contracts', // was "Government Activity"
        description: 'Federal contract awards by recipient and agency (USAspending.gov)',
        href: '/datasets/government/contracts',
        live: true,
        source: 'USAspending.gov',
        sourceType: 'gov',
      },
      {
        label: 'Committee Assignments', // was "Congressional"
        description: 'Which committees members sit on, cross-referenced with their trades',
        href: '/datasets/committees',
        live: true,
        source: 'congress-legislators project (House Clerk and Senate records)',
        sourceType: 'gov',
      },
    ],
  },
  {
    id: 'titans',
    label: 'Titans Shadow',
    color: 'var(--info)',
    biIcon: 'bi-buildings',
    corner: 'TITANS SHADOW',
    tagline: 'Keep up with the giants of finance',
    blurb:
      'Institutional and corporate-insider filings: 13F positions, 13D/13G stakes in Whale Moves, insider trades, executive pay and ETF holdings.',
    items: [
      // orbital sources
      {
        label: 'Institutional',
        description: 'SEC quarterly 13F institutional investor holdings and position changes',
        href: '/datasets/institutional',
        live: true,
        source: 'SEC EDGAR, Form 13F-HR',
        sourceType: 'gov',
      },
      // folded in from the old nav buckets
      {
        label: 'Insider Trading', // was "SEC & Institutional"
        description: 'Corporate officer and director Form 4 transactions',
        href: '/datasets/insider',
        live: true,
        source: 'SEC EDGAR, Form 4',
        sourceType: 'gov',
      },
      {
        label: 'Executive Compensation', // was "SEC & Institutional"
        description: 'Named-executive pay and equity awards from proxy filings',
        href: '/datasets/executive-compensation',
        live: true,
        source: 'SEC EDGAR XBRL, pay versus performance',
        sourceType: 'gov',
      },
      {
        label: 'Whale Moves', // composite-scored 13F changes + 13D/13G stakes
        description:
          "Institutional and activist bets ranked by conviction, position as a share of the filer's own book, newness, and concentration, not raw size",
        href: '/datasets/whale-moves',
        live: true,
        source: 'SEC EDGAR: 13F / 13D/13G (Ezana composite score)',
        sourceType: 'gov',
      },
      {
        label: 'ETF Holdings', // was "SEC & Institutional"
        description: 'ETF constituent weights and the flows that move them',
        href: '/datasets/etf-holdings',
        live: true,
        source: 'SEC EDGAR, Form N-PORT',
        sourceType: 'gov',
      },
    ],
  },
  {
    id: 'eyes',
    label: 'Eyes Above',
    color: 'var(--cyan)',
    biIcon: 'bi-broadcast-pin',
    corner: 'EYES ABOVE',
    tagline: 'Watch the economy from above',
    blurb:
      'Real-world activity from above: ship traffic through ports and chokepoints, supply chain pressure, night lights from satellites, patent momentum and commercial real estate.',
    items: [
      {
        label: 'Patent Activity',
        description: 'Granted U.S. patents by company, with 12-month momentum and technology mix',
        href: '/datasets/patents',
        live: true,
        source: 'USPTO PatentsView (PatentSearch API)',
        sourceType: 'gov',
      },
      {
        label: 'Satellite Imagery',
        description:
          'Monthly night-lights brightness over ports, industrial areas, energy basins and cities',
        href: '/datasets/night-lights',
        live: true,
        source: 'NASA Black Marble (VIIRS night lights)',
        sourceType: 'gov',
      },
      {
        label: 'Commercial Real Estate Activity',
        description: 'Market-wide CRE prices, bank credit, delinquency and construction spending',
        href: '/datasets/commercial-real-estate',
        live: true,
        source: 'FRED (Federal Reserve, BIS, Census)',
        sourceType: 'gov',
      },
      {
        label: 'Supply Chain Monitoring',
        description:
          'Daily port calls and chokepoint transits, supply chain pressure and freight volumes',
        href: '/datasets/supply-chain',
        live: true,
        source: 'IMF PortWatch, NY Fed GSCPI, Cass Freight',
        sourceType: 'gov',
      },
    ],
  },
  {
    id: 'whispers',
    label: 'Consumer Whispers',
    color: 'var(--orange)',
    biIcon: 'bi-graph-up-arrow',
    corner: 'CONSUMER WHISPERS',
    tagline: 'Catch signals from shifts in consumer behaviour',
    blurb:
      'Alternative demand signals, search interest, web traffic, app installs, and card-spend trends. On the roadmap.',
    items: [
      // the old nav "Alternative Signals" bucket folds into these orbital sources
      /* One item, one page (Dec 4 2026): Wikipedia attention and search interest
         were two entries for the same /datasets/alternative page. The live data is
         Wikipedia article views (a public-attention proxy, never presented as
         search volume); Google Trends is not connected. Live since Dec 3 2026
         after the backfill was checked against the Wikimedia API. */
      {
        label: 'Search Interest & Attention',
        description:
          'Daily Wikipedia article views for curated companies and brands, a public-attention proxy. Google Trends search data is not connected yet.',
        href: '/datasets/alternative',
        live: true,
        source: 'Wikimedia Analytics API (CC0)',
        sourceType: 'public',
      },
      {
        label: 'Web Traffic Analytics',
        description: 'Similarweb audience trends and traffic patterns',
        href: '/datasets/alternative',
        live: 'preview',
        source: 'Cloudflare Radar · Similarweb',
        sourceType: 'public',
      },
      {
        label: 'App Download Velocity',
        description: 'Application growth and adoption-rate tracking',
        href: '/datasets/alternative',
        live: 'preview',
        source: 'Commercial (data.ai / Sensor Tower)',
        sourceType: 'none',
      },
      {
        /* Live Dec 4 2026, after real Census observations were verified on the
           production page. Survey estimates of business sales, not card or
           transaction data. */
        label: 'Consumer Spending Trends',
        description:
          'U.S. retail and food services sales by category, monthly from 1992 (Census survey estimates, nominal)',
        href: '/datasets/alternative?dataset=spending',
        live: true,
        source: 'U.S. Census Bureau MARTS (census.gov)',
        sourceType: 'gov',
      },
    ],
  },
  {
    id: 'hive',
    label: 'The Hive',
    color: 'var(--pink)',
    biIcon: 'bi-people',
    corner: 'THE HIVE',
    tagline: 'Tap into the collective wisdom',
    blurb:
      'Crowd and market-consensus signals: prediction-market odds and crowd forecasts today, with community and retail sentiment on the roadmap.',
    items: [
      {
        label: 'Prediction Markets', // = orbital "Prediction Market Odds"; old nav "Prediction Markets"
        description: 'Real-money market consensus and event odds (Polymarket, Kalshi)',
        href: '/datasets/prediction-markets',
        live: true,
        source: 'Polymarket · Kalshi',
        sourceType: 'public',
      },
      {
        label: 'Platform Community Signals',
        description: 'Ezana user watchlists, discussions, and posts',
        href: '/datasets/community-signals',
        live: 'preview',
        source: 'Ezana first-party',
        sourceType: 'none',
      },
      {
        label: 'Retail Sentiment Data',
        description: 'Reddit, StockTwits, and social-media investor activity',
        href: '/datasets/retail-sentiment',
        live: 'preview',
        source: 'Reddit · StockTwits',
        sourceType: 'public',
      },
      {
        label: 'Crowdsourced Intelligence',
        description: 'Crowd forecasts on politics, markets and world events (Manifold, play money)',
        href: '/datasets/crowd-forecasts',
        live: true,
        source: 'Manifold',
        sourceType: 'public',
      },
    ],
  },
  {
    id: 'lighthouse',
    label: 'Global Empire Lighthouse',
    color: 'var(--indigo)',
    biIcon: 'bi-globe2',
    corner: 'GLOBAL EMPIRE LIGHTHOUSE',
    tagline: 'Track shifts in global power and trade',
    blurb:
      'Macro and geopolitical context: global indicators, geopolitical risk and sanctions today, with GDELT events ahead.',
    items: [
      /* The dimension's own page (its hub slug): Ezana's ranking, scored from
         the World Bank series below. */
      {
        label: 'Global Empire Rankings',
        description:
          "Ezana's composite of sourced power dimensions, with every dimension's full table",
        href: '/datasets/global-empire-lighthouse',
        live: true,
        source: 'World Bank Indicators API (CC BY 4.0) · Ezana scoring',
        sourceType: 'gov',
      },
      {
        label: 'OECD Macro Data',
        description:
          'OECD member-country macro indicators: composite leading indicators, GDP growth, CPI, unemployment and policy rates',
        href: '/datasets/oecd-macro',
        live: true,
        source: 'OECD SDMX API (CC BY 4.0)',
        sourceType: 'gov',
      },
      {
        label: 'Global & Macro', // folded in from the old "Markets" bucket
        description: 'Macro indicators, global markets, and billionaire / wealth tracking',
        href: '/datasets/global',
        live: 'preview',
        source: 'FRED · World Bank · OECD',
        sourceType: 'gov',
      },
      {
        label: 'World Bank Economic Indicators',
        description:
          'GDP growth, inflation, unemployment, debt, trade and reserves for every country, from 2000',
        href: '/datasets/world-bank',
        live: true,
        source: 'World Bank Indicators API (CC BY 4.0)',
        sourceType: 'gov',
      },
      {
        label: 'Geopolitical Risk Indices',
        description:
          'Newspaper-based geopolitical risk index, global and for 44 countries, monthly since 1985',
        href: '/datasets/geopolitical-risk',
        live: true,
        source: 'Caldara and Iacoviello GPR index (CC BY)',
        sourceType: 'public',
      },
      {
        label: 'Sanctions & Trade Policy Tracking',
        description: 'Additions to and removals from the US Treasury OFAC sanctions list',
        href: '/datasets/sanctions',
        live: true,
        source: 'US Treasury OFAC',
        sourceType: 'gov',
      },
      {
        label: 'GDELT Global Events Database',
        description: 'Global news events and geopolitical developments in real time',
        href: '/datasets/global',
        live: 'preview',
        source: 'GDELT 2.0 API',
        sourceType: 'public',
      },
    ],
  },
  {
    id: 'regulatory',
    label: 'Regulatory Winds',
    color: 'var(--amber)',
    biIcon: 'bi-journal-text',
    corner: 'REGULATORY WINDS',
    tagline: 'Anticipate regulatory and legal catalysts before they hit',
    blurb:
      'Legal and policy catalysts: agency rulings from the Federal Register today, with legislation, litigation and enforcement on the roadmap.',
    items: [
      {
        label: 'New Laws & Policy Legislation',
        description: 'Congressional bills, new legislation, and policy changes',
        href: '/datasets/legislation',
        live: 'preview',
        source: 'Congress.gov · GovInfo',
        sourceType: 'gov',
      },
      {
        label: 'Lawsuits & Legal Proceedings',
        description: 'Class actions, litigation tracking, and legal settlements',
        href: '/datasets/lawsuits',
        live: 'preview',
        source: 'CourtListener · PACER',
        sourceType: 'public',
      },
      {
        label: 'Regulatory Investigations & Enforcement',
        description: 'SEC enforcement, FTC investigations, and agency actions',
        href: '/datasets/enforcement',
        live: 'preview',
        source: 'SEC · DOJ · FTC feeds',
        sourceType: 'gov',
      },
      {
        /* Live Dec 4 2026, after real Federal Register documents were verified on
           the production page. Covers what the Federal Register publishes, not every
           approval, denial or enforcement action. */
        label: 'Government Agency Rulings & Decisions',
        description:
          'Federal Register rules, proposed rules and notices from financial, health, technology, energy and transportation regulators',
        href: '/datasets/agency-rulings',
        live: true,
        source: 'Federal Register API (federalregister.gov)',
        sourceType: 'gov',
      },
    ],
  },
];

/** id → dimension, for O(1) lookups. */
export const DIMENSION_BY_ID = DATASET_TAXONOMY.reduce((m, d) => ((m[d.id] = d), m), {});

/** Ordered list of the 7 ids (orbital order). */
export const DIMENSION_IDS = DATASET_TAXONOMY.map((d) => d.id);

/** Radar hover-card details keyed by dimension id ({ tagline, sources[] }). */
export const DIMENSION_SOURCE_DETAILS = DATASET_TAXONOMY.reduce((acc, d) => {
  acc[d.id] = {
    tagline: d.tagline,
    sources: d.items.map((it) => ({ name: it.label, description: it.description, live: it.live })),
  };
  return acc;
}, {});

/** Count of live (page-backed) vs roadmap items across all dimensions. */
export const TAXONOMY_STATS = DATASET_TAXONOMY.reduce(
  (s, d) => {
    for (const it of d.items) it.live === true ? (s.live += 1) : (s.roadmap += 1);
    return s;
  },
  { live: 0, roadmap: 0, dimensions: DATASET_TAXONOMY.length },
);

/**
 * Source-attribution metadata (from Ezana_Dataset_Sources_Reference). Each item
 * carries `source` (the recommended provider) + `sourceType`:
 *   gov      — free U.S. government API (🟢): SEC EDGAR, USAspending, FEC, USPTO…
 *   public   — free non-gov / public API (🔵): Polymarket, GDELT, CourtListener…
 *   licensed — paid/keyed commercial data (🟡): equity prices/fundamentals (FMP,
 *              Finnhub, Alpha Vantage) — there is no government stock-price API.
 *   none     — no clean free source; genuinely commercial or first-party (⚪),
 *              kept honest as roadmap rather than claiming coverage.
 * The label is what powers the small source tag on the datasets overview.
 */
export const SOURCE_TYPE_META = {
  gov: { label: 'Gov API', tone: 'gov' },
  public: { label: 'Free API', tone: 'public' },
  licensed: { label: 'Licensed', tone: 'licensed' },
  none: { label: 'Commercial', tone: 'none' },
};

/**
 * Three states, not two. `live: true` is a dataset with real data behind it;
 * `live: 'preview'` is a page that exists and is worth opening but is showing
 * sample data (its source is not connected yet: admin and demo accounts see
 * labelled sample content, everyone else an honest empty state); `live: false`
 * is a roadmap entry with no page at all.
 *
 * The distinction matters because `'preview'` is a truthy string, so every
 * `it.live ?` check silently promoted it to fully live, including the counts
 * that tell a visitor how many datasets are real. Navigation and truth are
 * separate questions, so they get separate helpers: use isNavigable to decide
 * whether to render a link, and isFullyLive for any badge, count or claim.
 */
export function isNavigable(item) {
  return item?.live === true || item?.live === 'preview';
}

export function isFullyLive(item) {
  return item?.live === true;
}

export function isPreview(item) {
  return item?.live === 'preview';
}
