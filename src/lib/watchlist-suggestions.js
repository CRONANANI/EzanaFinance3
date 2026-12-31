/**
 * Company suggestions for the New watchlist dialog, from the name of the list.
 *
 *   1. Words of the name against the curated themes: the broad ones here and the narrower ones in
 *      watchlist/themes.js. When a name asks for two themes, their companies take turns.
 *   2. Whatever room is left is filled from every listed company Ezana knows, by its industry or
 *      its name (/api/watchlists/suggest), largest first. So "steel", "trucking" or "Nucor" finds
 *      companies without anyone having written the word down here.
 *   3. Live prices are added. Without them the suggestions still show.
 */
import { THEMES } from '@/lib/watchlist/themes';

/** @typedef {{symbol: string, name: string, sector?: string, price?: number, changePct?: number}} Suggestion */

export const MAX_SUGGESTIONS = 12;

/** The broad themes. */
const THEME_MAP = {
  ai: [
    { symbol: 'NVDA', name: 'NVIDIA Corporation', sector: 'Semiconductors' },
    { symbol: 'MSFT', name: 'Microsoft Corporation', sector: 'Software' },
    { symbol: 'GOOGL', name: 'Alphabet Inc.', sector: 'Internet' },
    { symbol: 'META', name: 'Meta Platforms Inc.', sector: 'Internet' },
    { symbol: 'PLTR', name: 'Palantir Technologies', sector: 'Software' },
    { symbol: 'AMD', name: 'Advanced Micro Devices', sector: 'Semiconductors' },
    { symbol: 'SMCI', name: 'Super Micro Computer', sector: 'Hardware' },
    { symbol: 'AVGO', name: 'Broadcom Inc.', sector: 'Semiconductors' },
  ],
  dividend: [
    { symbol: 'JNJ', name: 'Johnson & Johnson', sector: 'Healthcare' },
    { symbol: 'PG', name: 'Procter & Gamble', sector: 'Consumer Staples' },
    { symbol: 'KO', name: 'Coca-Cola Company', sector: 'Consumer Staples' },
    { symbol: 'PEP', name: 'PepsiCo Inc.', sector: 'Consumer Staples' },
    { symbol: 'MCD', name: "McDonald's Corporation", sector: 'Consumer Discretionary' },
    { symbol: 'XOM', name: 'Exxon Mobil Corporation', sector: 'Energy' },
    { symbol: 'O', name: 'Realty Income Corp.', sector: 'REIT' },
    { symbol: 'T', name: 'AT&T Inc.', sector: 'Telecom' },
  ],
  energy: [
    { symbol: 'XOM', name: 'Exxon Mobil Corporation', sector: 'Energy' },
    { symbol: 'CVX', name: 'Chevron Corporation', sector: 'Energy' },
    { symbol: 'COP', name: 'ConocoPhillips', sector: 'Energy' },
    { symbol: 'SLB', name: 'Schlumberger', sector: 'Energy' },
    { symbol: 'OXY', name: 'Occidental Petroleum', sector: 'Energy' },
    { symbol: 'EOG', name: 'EOG Resources', sector: 'Energy' },
  ],
  green: [
    { symbol: 'TSLA', name: 'Tesla Inc.', sector: 'Auto' },
    { symbol: 'ENPH', name: 'Enphase Energy', sector: 'Solar' },
    { symbol: 'FSLR', name: 'First Solar Inc.', sector: 'Solar' },
    { symbol: 'NEE', name: 'NextEra Energy', sector: 'Utilities' },
    { symbol: 'PLUG', name: 'Plug Power Inc.', sector: 'Clean Energy' },
    { symbol: 'SEDG', name: 'SolarEdge Technologies', sector: 'Solar' },
    { symbol: 'RIVN', name: 'Rivian Automotive', sector: 'Auto' },
  ],
  tech: [
    { symbol: 'AAPL', name: 'Apple Inc.', sector: 'Technology' },
    { symbol: 'MSFT', name: 'Microsoft Corporation', sector: 'Software' },
    { symbol: 'GOOGL', name: 'Alphabet Inc.', sector: 'Internet' },
    { symbol: 'AMZN', name: 'Amazon.com Inc.', sector: 'Internet' },
    { symbol: 'META', name: 'Meta Platforms Inc.', sector: 'Internet' },
    { symbol: 'NVDA', name: 'NVIDIA Corporation', sector: 'Semiconductors' },
    { symbol: 'CRM', name: 'Salesforce Inc.', sector: 'Software' },
    { symbol: 'ORCL', name: 'Oracle Corporation', sector: 'Software' },
  ],
  finance: [
    { symbol: 'JPM', name: 'JPMorgan Chase & Co.', sector: 'Banks' },
    { symbol: 'BAC', name: 'Bank of America', sector: 'Banks' },
    { symbol: 'GS', name: 'Goldman Sachs', sector: 'Banks' },
    { symbol: 'V', name: 'Visa Inc.', sector: 'Payments' },
    { symbol: 'MA', name: 'Mastercard Inc.', sector: 'Payments' },
    { symbol: 'WFC', name: 'Wells Fargo & Co.', sector: 'Banks' },
    { symbol: 'MS', name: 'Morgan Stanley', sector: 'Banks' },
  ],
  healthcare: [
    { symbol: 'UNH', name: 'UnitedHealth Group', sector: 'Healthcare' },
    { symbol: 'JNJ', name: 'Johnson & Johnson', sector: 'Healthcare' },
    { symbol: 'LLY', name: 'Eli Lilly and Company', sector: 'Pharma' },
    { symbol: 'PFE', name: 'Pfizer Inc.', sector: 'Pharma' },
    { symbol: 'ABBV', name: 'AbbVie Inc.', sector: 'Pharma' },
    { symbol: 'MRK', name: 'Merck & Co.', sector: 'Pharma' },
    { symbol: 'TMO', name: 'Thermo Fisher Scientific', sector: 'Life Sciences' },
  ],
  crypto: [
    { symbol: 'COIN', name: 'Coinbase Global', sector: 'Fintech' },
    { symbol: 'MSTR', name: 'MicroStrategy Inc.', sector: 'Software' },
    { symbol: 'MARA', name: 'Marathon Digital', sector: 'Crypto Mining' },
    { symbol: 'RIOT', name: 'Riot Platforms', sector: 'Crypto Mining' },
    { symbol: 'HUT', name: 'Hut 8 Corp.', sector: 'Crypto Mining' },
  ],
  semiconductor: [
    { symbol: 'NVDA', name: 'NVIDIA Corporation', sector: 'Semiconductors' },
    { symbol: 'AMD', name: 'Advanced Micro Devices', sector: 'Semiconductors' },
    { symbol: 'TSM', name: 'Taiwan Semiconductor', sector: 'Semiconductors' },
    { symbol: 'AVGO', name: 'Broadcom Inc.', sector: 'Semiconductors' },
    { symbol: 'INTC', name: 'Intel Corporation', sector: 'Semiconductors' },
    { symbol: 'QCOM', name: 'Qualcomm Inc.', sector: 'Semiconductors' },
    { symbol: 'MU', name: 'Micron Technology', sector: 'Semiconductors' },
  ],
  consumer: [
    { symbol: 'AMZN', name: 'Amazon.com Inc.', sector: 'Internet' },
    { symbol: 'WMT', name: 'Walmart Inc.', sector: 'Retail' },
    { symbol: 'HD', name: 'Home Depot Inc.', sector: 'Retail' },
    { symbol: 'NKE', name: 'Nike Inc.', sector: 'Apparel' },
    { symbol: 'SBUX', name: 'Starbucks Corporation', sector: 'Restaurants' },
  ],
  defense: [
    { symbol: 'LMT', name: 'Lockheed Martin', sector: 'Defense' },
    { symbol: 'RTX', name: 'RTX Corporation', sector: 'Defense' },
    { symbol: 'NOC', name: 'Northrop Grumman', sector: 'Defense' },
    { symbol: 'GD', name: 'General Dynamics', sector: 'Defense' },
    { symbol: 'BA', name: 'Boeing Company', sector: 'Aerospace' },
  ],
  reit: [
    { symbol: 'O', name: 'Realty Income Corp.', sector: 'REIT' },
    { symbol: 'PLD', name: 'Prologis Inc.', sector: 'REIT' },
    { symbol: 'AMT', name: 'American Tower Corp.', sector: 'REIT' },
    { symbol: 'SPG', name: 'Simon Property Group', sector: 'REIT' },
    { symbol: 'EQIX', name: 'Equinix Inc.', sector: 'REIT' },
  ],
  travel: [
    { symbol: 'DAL', name: 'Delta Air Lines', sector: 'Airlines' },
    { symbol: 'UAL', name: 'United Airlines Holdings', sector: 'Airlines' },
    { symbol: 'AAL', name: 'American Airlines Group', sector: 'Airlines' },
    { symbol: 'BKNG', name: 'Booking Holdings', sector: 'Travel' },
    { symbol: 'ABNB', name: 'Airbnb Inc.', sector: 'Travel' },
    { symbol: 'MAR', name: 'Marriott International', sector: 'Hotels' },
  ],
};

/** Words that ask for a broad theme. */
const KEYWORDS = [
  [['ai', 'a.i.', 'artificial intelligence', 'machine learning', 'ml', 'deep learning'], 'ai'],
  [['chip', 'chipmaker', 'semi', 'semis', 'semiconductor', 'silicon', 'gpu'], 'semiconductor'],
  [['dividend', 'income', 'yield', 'dividend king', 'aristocrat', 'payout'], 'dividend'],
  [['reit', 'real estate', 'property', 'properties', 'landlord'], 'reit'],
  [
    [
      'green',
      'clean energy',
      'renewable',
      'solar',
      'wind',
      'esg',
      'sustainability',
      'sustainable',
      'climate',
    ],
    'green',
  ],
  [['oil', 'gas', 'petroleum', 'energy', 'crude', 'fossil fuel'], 'energy'],
  [
    ['crypto', 'cryptocurrency', 'bitcoin', 'ethereum', 'blockchain', 'web3', 'bitcoin miner'],
    'crypto',
  ],
  [['bank', 'banking', 'finance', 'financial', 'wall street', 'lender'], 'finance'],
  [
    [
      'health',
      'healthcare',
      'health care',
      'pharma',
      'pharmaceutical',
      'medical',
      'medicine',
      'drug',
      'drugmaker',
    ],
    'healthcare',
  ],
  [['travel', 'hotel', 'hospitality', 'tourism'], 'travel'],
  [['defense', 'defence', 'military', 'aerospace', 'weapon', 'missile', 'war'], 'defense'],
  [
    ['consumer', 'retail', 'retailer', 'shopping', 'discount store', 'department store'],
    'consumer',
  ],
  [
    [
      'tech',
      'technology',
      'big tech',
      'faang',
      'mag 7',
      'mag7',
      'magnificent',
      'mega cap',
      'growth',
    ],
    'tech',
  ],
];

const THEME_LIST = [
  ...KEYWORDS.map(([words, id]) => ({ words, companies: THEME_MAP[id] })),
  ...THEMES.map((t) => ({
    words: t.words,
    companies: t.companies.map((c) => {
      const [symbol, name, sector] = c.split('|');
      return { symbol, name, sector };
    }),
  })),
];

const clean = (text) =>
  ` ${String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .trim()} `;
/* One form for "bank" and "banks", "battery" and "batteries". */
const stem = (w) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w);
const stems = (text) => clean(text).trim().split(' ').filter(Boolean).map(stem);

/**
 * How well a theme's word fits a name, 0 when it does not: whole words, so "ai" is not found in
 * "retail" nor "ev" in "seven". The word still being typed fits what it begins ("semicond").
 */
function fit(word, words) {
  const want = stems(word);
  for (let i = 0; i + want.length <= words.length; i += 1)
    if (want.every((w, k) => words[i + k] === w)) return want.length * 2;
  const last = words.at(-1) || '';
  return want.length === 1 && last.length >= 4 && want[0].startsWith(last) ? 1 : 0;
}

/** The themes a name asks for, the closest first, as one list of companies that take turns. */
export function themeCompanies(name, max = MAX_SUGGESTIONS) {
  const words = stems(name);
  if (!words.length) return [];
  const hits = THEME_LIST.map((t) => ({ t, n: Math.max(...t.words.map((w) => fit(w, words))) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  const best = hits[0]?.n || 0;
  /* "Data center" is a closer reading than "data": a longer phrase leaves out one-word themes. */
  const lists = hits.filter((x) => x.n >= Math.min(best, 4)).map((x) => x.t.companies);
  const seen = new Map();
  for (let i = 0; seen.size < max && lists.some((l) => i < l.length); i += 1)
    for (const l of lists) if (l[i] && !seen.has(l[i].symbol)) seen.set(l[i].symbol, l[i]);
  return [...seen.values()].slice(0, max);
}

/**
 * Enrich suggestion list with live price + day-change from the batch-quotes API.
 * Fails silently: suggestions still render without a price.
 */
async function enrichWithQuotes(list) {
  if (!list.length) return list;
  try {
    const symbols = list.map((s) => s.symbol).join(',');
    const res = await fetch(`/api/market/batch-quotes?symbols=${encodeURIComponent(symbols)}`);
    if (!res.ok) return list;
    const data = await res.json();
    const quotes = data?.quotes || {};
    return list.map((s) => {
      const q = quotes[s.symbol];
      if (!q) return s;
      return {
        ...s,
        price: typeof q.price === 'number' ? q.price : s.price,
        changePct: typeof q.changePercent === 'number' ? q.changePercent : s.changePct,
      };
    });
  } catch {
    return list;
  }
}

/** Listed companies whose industry or name holds the words, largest first. */
async function fromIndustries(name) {
  try {
    const res = await fetch(`/api/watchlists/suggest?q=${encodeURIComponent(name.trim())}`, {
      credentials: 'include',
    });
    return res.ok ? (await res.json()).companies || [] : [];
  } catch {
    return [];
  }
}

/**
 * Up to MAX_SUGGESTIONS companies for the name of a list.
 * @param {string} name  what the member typed
 * @returns {Promise<Suggestion[]>}
 */
export async function getThemeSuggestions(name) {
  const own = themeCompanies(name);
  const have = new Set(own.map((c) => c.symbol));
  const more =
    own.length < MAX_SUGGESTIONS && clean(name).trim().length >= 3
      ? (await fromIndustries(name)).filter((c) => !have.has(c.symbol))
      : [];
  return enrichWithQuotes([...own, ...more].slice(0, MAX_SUGGESTIONS));
}

export const __TEST_ONLY__ = { THEME_LIST };
