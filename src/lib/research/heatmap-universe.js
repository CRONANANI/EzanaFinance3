/**
 * US Equities heatmap universe (Nov 30, 2026): the large caps shown on the
 * Stock Market Heatmap, by sector. Shared by the card (layout) and the
 * returns route (which symbols to price), so the two never disagree. Returns
 * come live from the price-change endpoint (lib/research/heatmap-returns.js);
 * nothing here is a figure.
 */
export const HEATMAP_UNIVERSE = Object.freeze({
  Technology: [
    'MSFT',
    'AAPL',
    'NVDA',
    'GOOGL',
    'META',
    'AVGO',
    'ADBE',
    'CRM',
    'ORCL',
    'AMD',
    'INTC',
    'CSCO',
  ],
  Finance: ['BRK.B', 'JPM', 'V', 'MA', 'BAC', 'WFC', 'GS', 'MS'],
  Healthcare: ['LLY', 'UNH', 'JNJ', 'MRK', 'ABBV', 'PFE', 'TMO', 'ABT'],
  Consumer: ['AMZN', 'TSLA', 'WMT', 'HD', 'COST', 'MCD', 'NKE', 'SBUX', 'DIS', 'NFLX'],
  Energy: ['XOM', 'CVX', 'COP', 'SLB'],
  Industrials: ['CAT', 'BA', 'UPS', 'LMT', 'GE'],
});

export const HEATMAP_SYMBOLS = Object.freeze(Object.values(HEATMAP_UNIVERSE).flat());

/**
 * Sector heatmap (Dec 6 2026): each of the eleven GICS sectors, priced through its Select
 * Sector SPDR ETF, the standard listed proxy for the sector. Keyed by the provider's canonical
 * sector name (lib/fmp/sector-performance.js), so a tile opens the existing sector panel.
 */
export const HEATMAP_SECTOR_ETFS = Object.freeze({
  Technology: 'XLK',
  'Financial Services': 'XLF',
  Healthcare: 'XLV',
  'Consumer Cyclical': 'XLY',
  'Consumer Defensive': 'XLP',
  'Communication Services': 'XLC',
  Industrials: 'XLI',
  Energy: 'XLE',
  Utilities: 'XLU',
  'Real Estate': 'XLRE',
  'Basic Materials': 'XLB',
});

/** Every symbol the returns route prices: the company map's stocks, then the sector ETFs. */
export const HEATMAP_PRICED_SYMBOLS = Object.freeze([
  ...HEATMAP_SYMBOLS,
  ...Object.values(HEATMAP_SECTOR_ETFS),
]);

/** The periods the card offers, in order, with the label each one reads as. */
export const HEATMAP_PERIODS = Object.freeze([
  { id: '1D', label: '1D', phrase: 'today' },
  { id: '1W', label: '1W', phrase: 'over the past week' },
  { id: '1M', label: '1M', phrase: 'over the past month' },
  { id: '3M', label: '3M', phrase: 'over 3 months' },
  { id: '6M', label: '6M', phrase: 'over 6 months' },
  { id: 'YTD', label: 'YTD', phrase: 'year to date' },
  { id: '1Y', label: '1Y', phrase: 'over the past year' },
]);

export const HEATMAP_DEFAULT_PERIOD = 'YTD';

/** Price-change endpoint field for each period. */
export const HEATMAP_PERIOD_FIELD = Object.freeze({
  '1D': '1D',
  '1W': '5D',
  '1M': '1M',
  '3M': '3M',
  '6M': '6M',
  YTD: 'ytd',
  '1Y': '1Y',
});
