/**
 * Development-only fixtures for the Sonar visual harness: quick-ping answers on the Sonar
 * page (SonarPingBoard). The country answer is the fixture the country-board tests use
 * (scripts/check-sonar-country-board.mjs); the company answer is shaped like the landing
 * pipeline's company dossier. Placeholder values; no production route imports this.
 */
const months = (n, from, step) =>
  Array.from({ length: n }, (_, i) => ({
    x: `${2024 + Math.floor((i + 9) / 12)}-${String(((i + 9) % 12) + 1).padStart(2, '0')}`,
    y: from + i * step,
  }));

export const COUNTRY_LIVE = {
  rawQuery: "Is Turkey's lira under pressure?",
  query: "Is Turkey's lira under pressure?",
  remaining: 4,
  sources: [
    { id: 'oecd-macro', label: 'OECD Economic Outlook', used: true },
    { id: 'echo', label: 'Ezana Echo', used: true },
    { id: 'gov-contracts', label: 'Government contracts', used: false },
  ],
  evidence: [
    {
      dataset: 'sanctions',
      title: 'Turkish entity listing',
      snippet: 'Listed 2025.',
      url: 'https://example.org/x',
    },
  ],
  webSources: [{ url: 'https://www.austindailyherald.com/a', title: 'Mower County residents' }],
  newsColumns: [
    {
      title: 'Turkey economy',
      items: [
        {
          url: 'https://apa.az/n1',
          title: 'Erdogan says South Korea could partner',
          source: 'Apa.az',
        },
      ],
    },
    { title: 'Markets', items: [] },
  ],
  dossier: {
    kind: 'country',
    name: 'Turkey',
    iso3: 'TUR',
    keyIndicators: [
      {
        id: 'gdp',
        label: 'Real GDP growth',
        value: '3.70% change on previous year',
        period: '2025',
      },
      {
        id: 'cpi',
        label: 'Consumer price inflation',
        value: '29.7% on a year earlier',
        period: 'Sep 2026',
      },
    ],
    keyChart: {
      stories: [
        {
          slug: 'eo-gdpv_annpct',
          decimals: 1,
          points: [
            { year: 2021, value: 11.4 },
            { year: 2022, value: 5.5 },
            { year: 2023, value: 5.1 },
            { year: 2024, value: 3.2 },
            { year: 2025, value: 3.2 },
            { year: 2026, value: 3.4, proj: true },
          ],
        },
      ],
    },
    matches: {
      oecd: {
        area: 'TUR',
        headline: [
          {
            slug: 'eo-cpi_ytypct',
            short: 'Inflation',
            unit: '%',
            decimals: 1,
            latest: { value: 28.9, year: 2025 },
            peer: { rank: 2, of: 30 },
          },
          {
            slug: 'eo-unr',
            short: 'Unemployment',
            unit: '%',
            decimals: 1,
            latest: { value: 10.0, year: 2025 },
          },
        ],
      },
      empire: {
        rank: 10,
        of: 13,
        year: 2025,
        coverage: { present: 6, total: 8 },
        href: '/datasets/empire-rankings',
        top: [{ name: 'Infrastructure', rank: 6, of: 7, score: 65.9 }],
      },
      macro: {
        count: 8,
        publishers: [
          'Eurostat (ec.europa.eu/eurostat)',
          'International Monetary Fund, IMF Data (data.imf.org)',
        ],
      },
      echo: [
        {
          slug: 'central-banks-buying',
          title: 'Central Banks Are Buying',
          excerpt: 'Central banks bought more than 1,000 tonnes.',
        },
      ],
      markets: [
        {
          question: 'Will Turkey join the Abraham Accords before 2027?',
          probability: 0.03,
          platform: 'polymarket',
        },
      ],
    },
    intel: {
      iso3: 'TUR',
      iso2: 'TR',
      place: 'Türkiye',
      currency: { code: 'TRY', name: 'Turkish lira', short: 'lira' },
      focus: 'FX risk',
      overall: 'elevated',
      assessmentLabel: 'Elevated pressure',
      asOf: '2026-11-06',
      brief: {
        answer: "By Ezana's thresholds, pressure on the lira is elevated.",
        assessmentLine: 'TRY per US dollar, Sep 2026: 48.65.',
        drivers: [
          {
            title: 'Continued depreciation',
            text: 'TRY per USD is 48.65, up 17.7% year over year.',
          },
          { title: 'High and persistent inflation', text: '29.7% (Sep 2026).' },
        ],
        scenarios: [{ name: 'Stabilisation', conditions: 'x', implication: 'y' }],
        monitor: [{ indicator: 'Reserves', why: 'z' }],
        bottomLine: 'Pressure is elevated.',
      },
      kpis: [
        {
          id: 'fx',
          label: 'TRY per USD',
          value: '48.65',
          period: 'Sep 2026',
          change: 'dollar +17.7% in a year',
        },
        {
          id: 'inflation',
          label: 'Inflation',
          value: '29.7%',
          period: 'Sep 2026',
          change: 'falling from 33.3%',
        },
        {
          id: 'policy',
          label: 'Policy rate',
          value: '37.0%',
          period: 'Sep 2026',
          change: '-3.50 pp in a year',
        },
      ],
      rows: [{ id: 'depreciation', label: 'Exchange-rate depreciation', level: 'elevated' }],
      missing: ['sovereign CDS spreads', 'inflation expectations'],
      charts: {
        fxMonthly: { points: months(24, 30, 0.8) },
        inflation: { points: months(40, 70, -1) },
        policy: { points: months(40, 50, -0.3) },
      },
      transmission: { nodes: [{ id: 'a' }] },
      sources: [
        'Bank for International Settlements, BIS Statistics (data.bis.org)',
        'Caldara, Dario and Matteo Iacoviello (2022), "Measuring Geopolitical Risk," American Economic Review',
      ],
    },
  },
};

const spark = Array.from({ length: 240 }, (_, i) => 420 + Math.sin(i / 18) * 30 + i * 0.15);
const sparkDates = Array.from({ length: 240 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 0, 2) + i * 864e5 * 1.45);
  return d.toISOString().slice(0, 10);
});

export const COMPANY_LIVE = {
  query: 'Lockheed Martin',
  rawQuery: 'Lockheed Martin',
  answer:
    'Fixture: Lockheed Martin holds dominant defense market share and $43.8 billion in expanded federal contracts, though recent awards are declining.\n\nFixture: 19 of 32 analysts rate it buy or strong buy, while 12 hold and 1 sells.\n\nFixture: federal contract obligations fell in fiscal 2026 versus fiscal 2025.',
  evidence: [
    {
      dataset: 'gov-contracts',
      title: 'Fixture award: F-35 sustainment',
      snippet: 'Department of Defense',
      url: 'https://example.com/a',
    },
    {
      dataset: 'congress',
      title: 'Fixture: Kevin Hern partial sale',
      snippet: 'House',
      url: 'https://example.com/b',
    },
    {
      dataset: 'lobbying',
      title: 'Fixture: Q3 lobbying filing',
      snippet: '$3.2M',
      url: 'https://example.com/c',
    },
  ],
  sources: [
    { id: 'gov-contracts', label: 'Government contracts', used: true },
    { id: 'congress', label: 'Congress trading', used: true },
    { id: 'lobbying', label: 'Lobbying', used: true },
  ],
  webSources: [{ url: 'https://example.com/web', title: 'Fixture web source' }],
  newsColumns: [
    {
      title: 'Defense Industry Relevant News',
      items: [
        {
          url: 'https://example.com/n1',
          title: 'Fixture: Teledyne Marine opens Plymouth AUV support centre',
          source: 'Ocean News',
        },
        {
          url: 'https://example.com/n2',
          title: 'Fixture: LSB Industries jury verdict against Leidos',
          source: 'Finviz',
        },
      ],
    },
  ],
  dossier: {
    kind: 'company',
    ticker: 'LMT',
    name: 'Lockheed Martin Corporation',
    fundamentals: {
      price: 455.1,
      marketCap: 1.07e11,
      peTtm: 16.2,
      evToEbitdaTtm: 13.4,
      dividendYieldPct: 2.8,
      changePct: -0.6,
    },
    profile: { exchange: 'NYSE', sector: 'Industrials', industry: 'Aerospace & Defense' },
    spark,
    sparkDates,
    sparkLabel: 'YTD',
    newsTitle: 'Defense Industry Relevant News',
    news: [
      {
        title: 'Fixture: Old Navy and Gap stores in Philly to close',
        url: 'https://example.com/x1',
        source: 'PhillyVoice',
        publishedAt: '2026-12-15',
      },
      {
        title: 'Fixture: Teledyne Marine opens Plymouth AUV support centre',
        url: 'https://example.com/x2',
        source: 'Ocean News',
        publishedAt: '2026-12-15',
      },
    ],
    echo: [],
    matches: {},
  },
};
