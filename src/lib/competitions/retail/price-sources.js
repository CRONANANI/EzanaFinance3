/**
 * Price providers for hosted competitions, and the order they are tried.
 * Server only. No database access here (see pricing.js for the stored price).
 *
 * Order: COMPETITION_PRICE_SOURCES, a comma list, tried left to right; each
 * provider is asked only for the symbols the ones before it could not price.
 * Default 'fmp' (today's behaviour). A provider without its key is skipped.
 *
 *   twelvedata  TWELVE_DATA_API_KEY   one credit per symbol, batched
 *   fmp         FMP_API_KEY           batch, else one request per symbol
 *
 * Only list a provider whose agreement with Ezana covers showing prices to
 * users of the app.
 *
 * Every provider answers the same way:
 *   { quotes: { SYMBOL: quote }, refused: null | 'plan' | 'limit' | 'auth' | 'down' }
 * so a refusal is reported (cron log, host console) and never looks like
 * "this ticker has no price".
 *
 * Tickers are spelled with a dot for a share class (BRK.B), as the order
 * ticket accepts them; each provider's own spelling stays inside its adapter.
 */
import { fetchWithTimeout } from '../../http/fetch-json.js';

const FMP_BASE = 'https://financialmodelingprep.com/stable';
const TWELVE_BASE = 'https://api.twelvedata.com';
const TIMEOUT_MS = 8000;
const GROUP = 100;
const POOL = 8;
const BATCH_REFUSED_MS = 30 * 60 * 1000;

/** Canonical competition ticker: BRK-B, brk/b and BRK.B are all BRK.B. */
export function canonicalSymbol(sym) {
  return String(sym || '')
    .trim()
    .toUpperCase()
    .replace(/[-/]/g, '.');
}

/** HTTP status -> why a provider refused (null: not a refusal). */
export function refusalOf(status) {
  if (status === 429) return 'limit';
  if (status === 402 || status === 403) return 'plan';
  if (status === 401) return 'auth';
  if (status >= 500 || status === 0) return 'down';
  return null;
}

const posNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

async function getJson(url, init, fetchImpl) {
  try {
    const res = await fetchImpl(url, { cache: 'no-store', ...init }, TIMEOUT_MS);
    if (!res.ok) return { status: res.status, data: null };
    return { status: res.status, data: await res.json() };
  } catch {
    return { status: 0, data: null };
  }
}

const groups = (list) => {
  const out = [];
  for (let i = 0; i < list.length; i += GROUP) out.push(list.slice(i, i + GROUP));
  return out;
};

/* ── FMP ─────────────────────────────────────────────────────── */

const fmpSpelling = (s) => s.replace(/\./g, '-');
let fmpBatchRefusedUntil = 0;
/** Test hook. */
export function resetRefusals() {
  fmpBatchRefusedUntil = 0;
}

function fmpQuote(row) {
  /* previousClose is never used as the price: that would date it wrongly. */
  const price = posNum(row?.price);
  if (!price || !row.symbol) return null;
  return {
    symbol: canonicalSymbol(row.symbol),
    name: row.name || null,
    price,
    exchange: row.exchange ? String(row.exchange).toUpperCase() : null,
    quoteAt: posNum(row.timestamp) ? Number(row.timestamp) * 1000 : null,
    previousClose: posNum(row.previousClose),
    source: 'fmp',
  };
}

export async function fmpSource(symbols, { key, fetchImpl = fetchWithTimeout, now = Date.now() }) {
  const quotes = {};
  const add = (rows) => {
    for (const row of Array.isArray(rows) ? rows : []) {
      const q = fmpQuote(row);
      if (q) quotes[q.symbol] = q;
    }
  };
  const k = encodeURIComponent(key);
  let refused = null;

  if (symbols.length > 1 && now >= fmpBatchRefusedUntil) {
    for (const g of groups(symbols)) {
      // eslint-disable-next-line no-await-in-loop
      const r = await getJson(
        `${FMP_BASE}/batch-quote?symbols=${encodeURIComponent(g.map(fmpSpelling).join(','))}&apikey=${k}`,
        {},
        fetchImpl,
      );
      add(r.data);
      const why = refusalOf(r.status);
      if (why === 'plan') {
        /* The plan has no batch endpoint: remember it, use single quotes. */
        fmpBatchRefusedUntil = now + BATCH_REFUSED_MS;
        break;
      }
      /* A usage limit or a bad key refuses single quotes too: stop asking. */
      if (why === 'limit' || why === 'auth') return { quotes, refused: why };
    }
  }

  const queue = symbols.filter((s) => !quotes[s]);
  const worker = async () => {
    while (queue.length && refused !== 'limit' && refused !== 'auth') {
      const s = queue.shift();
      // eslint-disable-next-line no-await-in-loop
      const r = await getJson(
        `${FMP_BASE}/quote?symbol=${encodeURIComponent(fmpSpelling(s))}&apikey=${k}`,
        {},
        fetchImpl,
      );
      add(Array.isArray(r.data) ? r.data : r.data ? [r.data] : []);
      const why = refusalOf(r.status);
      if (why) refused = refused === 'limit' || refused === 'auth' ? refused : why;
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL, queue.length) }, worker));
  return { quotes, refused };
}

/* ── Twelve Data ─────────────────────────────────────────────── */

/* Its exchange codes -> the names rules.US_EQUITY_EXCHANGES accepts. An
   unknown code passes through and the engine refuses the trade. */
const MIC_TO_EXCHANGE = Object.freeze({
  XNAS: 'NASDAQ',
  XNGS: 'NASDAQ',
  XNMS: 'NASDAQ',
  XNCM: 'NASDAQ',
  XNYS: 'NYSE',
  XASE: 'NYSE AMERICAN',
  ARCX: 'NYSE ARCA',
  BATS: 'BATS',
  CBOE: 'CBOE',
});

function twelveQuote(row, asked) {
  if (!row || row.status === 'error' || row.code) return null;
  const price = posNum(row.close);
  if (!price) return null;
  /* Competitions are US listings in dollars; a namesake on another market
     must never price a US holding. */
  if (row.currency && String(row.currency).toUpperCase() !== 'USD') return null;
  const mic = String(row.mic_code || '').toUpperCase();
  return {
    symbol: asked,
    name: row.name || null,
    price,
    exchange: MIC_TO_EXCHANGE[mic] || (row.exchange ? String(row.exchange).toUpperCase() : null),
    /* `timestamp` is the bar's opening time; last_quote_at is the price's. */
    quoteAt: posNum(row.last_quote_at) ? Number(row.last_quote_at) * 1000 : null,
    previousClose: posNum(row.previous_close),
    source: 'twelvedata',
  };
}

export async function twelveDataSource(symbols, { key, fetchImpl = fetchWithTimeout }) {
  const quotes = {};
  let refused = null;
  for (const g of groups(symbols)) {
    // eslint-disable-next-line no-await-in-loop
    const r = await getJson(
      `${TWELVE_BASE}/quote?symbol=${encodeURIComponent(g.join(','))}`,
      { headers: { Authorization: `apikey ${key}` } },
      fetchImpl,
    );
    /* Errors can arrive with HTTP 200 and a code in the body. */
    const topCode = r.data && r.data.status === 'error' ? Number(r.data.code) : null;
    const why = refusalOf(r.status) || (topCode ? refusalOf(topCode) : null);
    if (why) {
      refused = why;
      break;
    }
    if (!r.data || topCode) continue;
    const rows = g.length === 1 ? { [g[0]]: r.data } : r.data;
    for (const s of g) {
      const row = rows[s];
      const q = twelveQuote(row, s);
      if (q) quotes[s] = q;
      else if (row && refusalOf(Number(row.code)) === 'limit') refused = 'limit';
    }
  }
  return { quotes, refused };
}

/* ── The chain ───────────────────────────────────────────────── */

const SOURCES = Object.freeze({
  fmp: { env: 'FMP_API_KEY', run: fmpSource },
  twelvedata: { env: 'TWELVE_DATA_API_KEY', run: twelveDataSource },
});

export function sourceOrder(env = process.env) {
  const wanted = String(env.COMPETITION_PRICE_SOURCES || 'fmp')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => SOURCES[s]);
  return [...new Set(wanted.length ? wanted : ['fmp'])].filter((s) => env[SOURCES[s].env]);
}

/**
 * Ask the providers in order. Returns
 * { quotes: { SYMBOL: quote }, missing: [SYMBOL], refusals: [{ source, reason }] }.
 */
export async function fetchLivePrices(symbols = [], { env = process.env, fetchImpl, now } = {}) {
  const list = [...new Set(symbols.map(canonicalSymbol).filter(Boolean))];
  const quotes = {};
  const refusals = [];
  let missing = list;
  const order = sourceOrder(env);
  if (list.length && !order.length) refusals.push({ source: 'none', reason: 'not_configured' });
  for (const name of order) {
    if (!missing.length) break;
    const src = SOURCES[name];
    // eslint-disable-next-line no-await-in-loop
    const r = await src.run(missing, {
      key: env[src.env],
      ...(fetchImpl ? { fetchImpl } : {}),
      ...(now ? { now } : {}),
    });
    /* A price with no time cannot be checked for age: treat it as no price. */
    for (const s of missing) if (r.quotes[s]?.quoteAt) quotes[s] = r.quotes[s];
    if (r.refused) refusals.push({ source: name, reason: r.refused });
    missing = missing.filter((s) => !quotes[s]);
  }
  return { quotes, missing, refusals };
}
