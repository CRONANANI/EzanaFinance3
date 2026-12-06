/**
 * Server quotes for hosted competitions. One provider (FMP) so every player
 * is priced from the same source; a quote without a listing exchange or a
 * timestamp is treated as unusable for a fill. Server only.
 */
import { fetchFmpBatchQuotes, fetchFmpQuote, normalizeQuoteSymbol } from '@/lib/trading/server-quote';

function toQuote(q) {
  if (!q || !(q.price > 0)) return null;
  return {
    symbol: q.symbol,
    name: q.name || null,
    price: Number(q.price),
    exchange: q.exchange || null,
    quoteAt: q.timestamp ? q.timestamp * 1000 : null,
    previousClose: q.previousClose || null,
  };
}

export async function competitionQuote(symbol) {
  return toQuote(await fetchFmpQuote(normalizeQuoteSymbol(symbol)));
}

/** { SYMBOL: quote } for many symbols (missing symbols are absent). */
export async function competitionQuotes(symbols = []) {
  const raw = await fetchFmpBatchQuotes(symbols);
  const out = {};
  for (const [sym, q] of Object.entries(raw)) {
    const v = toQuote(q);
    if (v) out[sym] = v;
  }
  return out;
}

export function priceMap(quotes = {}) {
  return Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, q.price]));
}
