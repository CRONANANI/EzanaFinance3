/**
 * Server prices for hosted competitions. Server only.
 *
 * For each symbol, in order:
 *   0. a quote any page or job fetched in the last minute (one provider call
 *      then serves every player who holds the stock);
 *   1. a live quote from the providers in COMPETITION_PRICE_SOURCES
 *      (price-sources.js), the same order for every player;
 *   2. the last price Ezana stored for it (market_last_prices), marked
 *      `state: 'last_known'` with the time it was true;
 *   3. nothing. The holding is then listed as unpriced.
 *
 * Only a live quote can fill an order (competitionQuote, liveOnly). A stored
 * price only values holdings, and every screen that uses one says so.
 */
import { canonicalSymbol, fetchLivePrices } from './price-sources.js';

const TABLE = 'market_last_prices';
/* Longer than a long weekend: beyond it a stored price is not shown at all. */
export const LAST_PRICE_MAX_AGE_MS = 7 * 86400000;
/* A quote fetched this recently is reused instead of asked for again. */
export const REUSE_MS = 60 * 1000;

/** One live quote for the trade ticket or an order; null when there is none. */
export async function competitionQuote(symbol, opts = {}) {
  const s = canonicalSymbol(symbol);
  const { quotes } = await fetchLivePrices([s], opts);
  return quotes[s] ? { ...quotes[s], state: 'live' } : null;
}

async function readStored(db, symbols, now) {
  if (!db || !symbols.length) return {};
  try {
    const { data, error } = await db
      .from(TABLE)
      .select('symbol, price, quote_at, exchange, name, previous_close, source, fetched_at')
      .in('symbol', symbols);
    if (error) return {};
    const out = {};
    for (const r of data || []) {
      const at = Date.parse(r.quote_at);
      if (!(Number(r.price) > 0) || !(now - at <= LAST_PRICE_MAX_AGE_MS)) continue;
      out[r.symbol] = {
        symbol: r.symbol,
        name: r.name || null,
        price: Number(r.price),
        exchange: r.exchange || null,
        quoteAt: at,
        previousClose: r.previous_close != null ? Number(r.previous_close) : null,
        source: r.source,
        state: now - Date.parse(r.fetched_at) <= REUSE_MS ? 'live' : 'last_known',
      };
    }
    return out;
  } catch {
    return {};
  }
}

async function store(db, quotes) {
  const rows = Object.values(quotes).map((q) => ({
    symbol: q.symbol,
    price: q.price,
    quote_at: new Date(q.quoteAt).toISOString(),
    exchange: q.exchange,
    name: q.name,
    previous_close: q.previousClose,
    source: q.source,
  }));
  if (!db || !rows.length) return;
  try {
    /* The database keeps the newest quote per symbol whatever order writes land in. */
    const { error } = await db.rpc('store_market_last_prices', { p_rows: rows });
    if (error) console.warn('[competition-prices] last prices not stored:', error.message);
  } catch {
    /* A stored price is a backup: failing to save one never fails a request. */
  }
}

/**
 * Prices for many symbols, with what is wrong with them.
 * -> { quotes: { SYMBOL: quote }, delayed: [{ symbol, asOf }], unpriced: [SYMBOL], refusals }
 */
export async function competitionPrices(db, symbols = [], opts = {}) {
  const now = opts.now || Date.now();
  const all = [...new Set(symbols.map(canonicalSymbol).filter(Boolean))];
  if (!all.length) return { quotes: {}, delayed: [], unpriced: [], refusals: [] };
  const stored = await readStored(db, all, now);
  const quotes = {};
  for (const s of all) if (stored[s]?.state === 'live') quotes[s] = stored[s];
  const ask = all.filter((s) => !quotes[s]);
  const { quotes: live, missing, refusals } = await fetchLivePrices(ask, opts);
  await store(db, live);
  for (const [s, q] of Object.entries(live)) quotes[s] = { ...q, state: 'live' };
  for (const s of missing) if (stored[s]) quotes[s] = stored[s];
  return {
    quotes,
    delayed: missing.filter((s) => stored[s]).map((s) => ({ symbol: s, asOf: new Date(stored[s].quoteAt).toISOString() })),
    unpriced: missing.filter((s) => !stored[s]),
    refusals,
  };
}

/** The quote if it is live, else null: the only kind an order may fill on. */
export const liveOnly = (q) => (q && q.state === 'live' ? q : null);

export function priceMap(quotes = {}) {
  return Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, q.price]));
}
