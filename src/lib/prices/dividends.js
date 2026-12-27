/**
 * Cash dividends per share for one US ticker (Dec 27 2026). SERVER ONLY.
 *
 *   1. FMP dividends (adjusted for later splits), the app's main market data source
 *   2. Alpaca corporate actions, when FMP refuses the symbol
 *
 * Both are providers the app already uses. Returns rows oldest first, an empty list when a
 * source answered and had none, or null when no source could be read: "pays nothing" and
 * "could not be read" are different answers.
 */
const FMP = 'https://financialmodelingprep.com/stable/dividends';
const ALPACA = 'https://data.alpaca.markets/v1/corporate-actions';
const TIMEOUT_MS = 8000;

async function get(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers, cache: 'no-store', signal: ctrl.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const clean = (rows, from) => {
  const seen = new Map();
  for (const r of rows)
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.exDate) && r.exDate >= from && r.amount > 0)
      seen.set(`${r.exDate}:${r.special}:${r.amount}`, r);
  return [...seen.values()].sort((a, b) =>
    a.exDate < b.exDate ? -1 : a.exDate > b.exDate ? 1 : 0,
  );
};

/** Exported for tests: each provider's rows in one shape. */
export const fromFmp = (json, from) =>
  Array.isArray(json)
    ? clean(
        json.map((d) => ({
          exDate: String(d.date || '').slice(0, 10),
          payDate: d.paymentDate ? String(d.paymentDate).slice(0, 10) : null,
          amount: Number(d.adjDividend ?? d.dividend),
          special: /special|irregular/i.test(String(d.frequency || '')),
        })),
        from,
      )
    : null;
export const fromAlpaca = (json, ticker, from) =>
  json?.corporate_actions
    ? clean(
        (json.corporate_actions.cash_dividends || [])
          .filter((d) => !d.symbol || d.symbol === ticker)
          .map((d) => ({
            exDate: String(d.ex_date || '').slice(0, 10),
            payDate: d.payable_date || null,
            amount: Number(d.rate),
            special: d.special === true,
          })),
        from,
      )
    : null;

export async function getDividendHistory(ticker, from) {
  const t = String(ticker || '')
    .trim()
    .toUpperCase();
  if (!t) return null;
  const key = process.env.FMP_API_KEY;
  if (key) {
    const rows = fromFmp(
      await get(
        `${FMP}?symbol=${encodeURIComponent(t.replace(/\./g, '-'))}&apikey=${encodeURIComponent(key)}`,
      ),
      from,
    );
    if (rows) return rows;
  }
  const id = process.env.ALPACA_API_KEY;
  const secret = process.env.ALPACA_API_SECRET;
  if (!id || !secret) return null;
  const qs = new URLSearchParams({
    symbols: t,
    types: 'cash_dividend',
    start: from,
    end: new Date().toISOString().slice(0, 10),
    limit: '1000',
  });
  return fromAlpaca(
    await get(`${ALPACA}?${qs}`, { 'APCA-API-KEY-ID': id, 'APCA-API-SECRET-KEY': secret }),
    t,
    from,
  );
}
