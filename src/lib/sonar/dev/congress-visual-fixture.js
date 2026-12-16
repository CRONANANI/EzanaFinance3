/**
 * Development-only fixture for the Sonar visual harness: a member-of-Congress quick ping
 * (the "Nancy Pelosi" answer, CongressProfileReport). Placeholder values shaped like the
 * landing-politician dossier; nothing here is real disclosure data and no production route
 * imports it.
 */
const months = Array.from({ length: 60 }, (_, i) => {
  const y = 2022 + Math.floor(i / 12);
  return `${y}-${String((i % 12) + 1).padStart(2, '0')}`;
});
const series = months.map((_, i) => 38e6 + i * 260000 + Math.sin(i / 4) * 2.5e6);
const volMonths = months.map((_, i) => 1e6 + (i % 7) * 400000);

const TICKERS = ['AB', 'AVGO', 'NVDA', 'INTC', 'PANW', 'BE', 'GOOGL', 'AAPL'];
const NAMES = [
  'Bonds, notes and private assets',
  'AllianceBernstein Holding LP',
  'Broadcom Inc',
  'NVIDIA Corporation',
  'Intel Corporation',
  'Palo Alto Networks, Inc.',
  'Bloom Energy Corporation',
  'Alphabet Inc',
];

export const CONGRESS_LIVE = {
  query: 'nancy pelosi',
  headline:
    "Fixture: Pelosi's latest disclosed trades show a shift from mega-cap tech exits to semiconductor and energy purchases.",
  dossier: {
    kind: 'politician',
    name: 'Nancy Pelosi',
    party: 'D',
    chamber: 'House',
    state: 'CA',
    bioguideId: 'P000197',
    headshot: null,
    headshots: [],
    series,
    seriesMonths: months,
    volume: {
      total: volMonths,
      bought: volMonths.map((v) => v * 0.6),
      sold: volMonths.map((v) => v * 0.4),
      count: volMonths.map(() => 3),
    },
    stats: { estValue: 52.21e6, openPositions: 29, trades12m: 37 },
    topHoldings: ['BONDS', 'AB', 'AVGO'],
    holdings: TICKERS.map((t, i) => ({
      ticker: t === 'AB' && i === 0 ? 'BONDS' : t,
      name: NAMES[i],
      share: 0.158 - i * 0.015,
    })),
    similar: [
      {
        name: 'Matt Van Epps',
        party: 'R',
        state: 'TN',
        chamber: 'House',
        sharedCount: 6,
        shared: ['AAPL', 'MSFT', 'NVDA'],
        headshots: [],
      },
      {
        name: 'James Comer',
        party: 'R',
        state: 'KY',
        chamber: 'House',
        sharedCount: 8,
        shared: ['AAPL', 'AMZN', 'AVGO'],
        headshots: [],
      },
      {
        name: 'Daniel Meuser',
        party: 'R',
        state: 'PA',
        chamber: 'House',
        sharedCount: 5,
        shared: ['AAPL', 'GOOGL', 'MSFT'],
        headshots: [],
      },
      {
        name: 'Morgan McGarvey',
        party: 'D',
        state: 'KY',
        chamber: 'House',
        sharedCount: 5,
        shared: ['AAPL', 'AMZN', 'MSFT'],
        headshots: [],
      },
    ],
    buys12m: [
      { ticker: 'INTC', count: 3, min: 250001, max: 6500000 },
      { ticker: 'BE', count: 2, min: 500001, max: 6000000 },
    ],
    sells12m: [{ ticker: 'AAPL', count: 1, min: 10000001, max: 50000000 }],
    recentTrades: [
      { ticker: 'WBD', type: 'sale', date: '2026-10-07', range: '$50,001 - $100,000' },
      { ticker: 'INTC', type: 'purchase', date: '2026-09-18', range: '$1,000,001 - $5,000,000' },
    ],
    committees: [],
    news: [
      {
        title: 'Fixture: China executive charged by US said underway before Nvidia chips',
        url: 'https://example.com/a',
        source: 'Ezana data',
        publishedAt: '2026-12-14',
      },
      {
        title: "Fixture: Nvidia's delayed 10-Q follows Super Micro and Olenox late filings",
        url: 'https://example.com/b',
        source: 'Ezana data',
        publishedAt: '2026-12-12',
      },
      {
        title: 'Fixture: Microchip spins out PMCS on Apr 1, IPO in 12-18 months',
        url: 'https://example.com/c',
        source: 'Ezana data',
        publishedAt: '2026-12-10',
      },
    ],
  },
  takeaways: [
    'Fixture: Ezana estimates the open disclosed portfolio at approximately $52.2M across 29 positions.',
    'Fixture: The largest holdings by estimated value are bonds, notes and private assets.',
    'Fixture: The pattern suggests a shift from large-cap technology toward semiconductors.',
  ],
};

export const CONGRESS_PARAGRAPHS = [
  'Fixture: Nancy Pelosi disclosed 37 trades over the last 12 months, with her largest recent activity concentrated in technology and energy stocks.',
];
