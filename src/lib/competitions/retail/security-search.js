/**
 * Find a US stock or ETF by company name or ticker, for the competition ticket.
 * Server only. Results come from the market data provider and are cached for a day;
 * when it does not answer, a short built-in list of large companies still does.
 * The ticket's own quote decides what can be traded.
 */
import { cacheGetOrSet } from '@/lib/cache';
import { fetchWithTimeout } from '../../http/fetch-json.js';
import { searchTickers } from '@/lib/tickerSearchData';
import { canonicalSymbol } from './price-sources.js';
import { US_EQUITY_EXCHANGES } from './rules.js';

const BASE = 'https://financialmodelingprep.com/stable';

export function pickSecurities(rows, query, limit = 8) {
  const seen = new Set();
  const q = query.toUpperCase();
  return (rows || [])
    .filter(
      (r) =>
        r?.symbol &&
        US_EQUITY_EXCHANGES.includes(String(r.exchange || r.exchangeShortName || '').toUpperCase()),
    )
    .map((r) => ({ symbol: canonicalSymbol(r.symbol), name: r.name || r.companyName || '' }))
    .filter(
      (r) =>
        /^[A-Z][A-Z0-9.]{0,9}$/.test(r.symbol) &&
        !/^[A-Z]{4}X$/.test(r.symbol) &&
        !seen.has(r.symbol) &&
        seen.add(r.symbol),
    )
    .sort(
      (a, b) =>
        (b.symbol === q) - (a.symbol === q) ||
        b.symbol.startsWith(q) - a.symbol.startsWith(q) ||
        a.symbol.length - b.symbol.length,
    )
    .slice(0, limit);
}

export async function searchSecurities(raw) {
  const q = String(raw || '')
    .trim()
    .slice(0, 40);
  if (!q || !/^[\p{L}\p{N} .&'-]+$/u.test(q)) return [];
  const known = () =>
    (searchTickers(q) || [])
      .slice(0, 8)
      .map((r) => ({ symbol: canonicalSymbol(r.ticker), name: r.name }));
  const key = process.env.FMP_API_KEY;
  if (!key) return known();
  const ask = async (kind) => {
    const url = `${BASE}/${kind}?query=${encodeURIComponent(q)}&limit=25&apikey=${encodeURIComponent(key)}`;
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, 5000);
    if (!res.ok) throw new Error(`search ${res.status}`);
    return res.json();
  };
  try {
    const hits = await cacheGetOrSet(
      `hosted-competitions:search:${q.toLowerCase()}`,
      86400,
      async () => {
        const both = await Promise.allSettled([ask('search-symbol'), ask('search-name')]);
        if (both.every((r) => r.status === 'rejected')) throw new Error('search unavailable');
        return pickSecurities(
          both.flatMap((r) => (r.status === 'fulfilled' && Array.isArray(r.value) ? r.value : [])),
          q,
        );
      },
    );
    return hits.length ? hits : known();
  } catch {
    return known();
  }
}
