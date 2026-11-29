/**
 * Ticker scope for staged SEC fundamentals runs (Sonar 6.5.2 final activation, Nov 29 2026).
 *
 * The SEC frames API returns every filer for a concept and period, so a backfill run of
 * /api/cron/ingest-fundamentals rewrites that window for the whole universe. An approved
 * backfill is approved for named companies (XOM, DMRC and XPRO, with SUPN excluded while its
 * two CIKs are unresolved), so the route accepts ?tickers= and writes only those tickers.
 *
 * parseTickerScope('XOM,dmrc, XPRO') -> Set { 'XOM', 'DMRC', 'XPRO' }; empty or absent -> null
 * (no scope, the earlier behaviour). Anything that is not a plausible ticker is rejected.
 */
const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;
export const MAX_SCOPED_TICKERS = 25;

export function parseTickerScope(raw) {
  const parts = String(raw || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (!parts.length) return null;
  if (parts.length > MAX_SCOPED_TICKERS) return { error: `at most ${MAX_SCOPED_TICKERS} tickers` };
  const bad = parts.filter((t) => !TICKER_RE.test(t));
  if (bad.length) return { error: `invalid ticker(s): ${bad.join(', ')}` };
  return new Set(parts);
}

/** Keep a row only when no scope is set or its ticker is in scope. */
export const inTickerScope = (scope, ticker) =>
  !(scope instanceof Set) || scope.has(String(ticker || '').toUpperCase());
