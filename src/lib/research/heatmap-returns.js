/**
 * Heatmap returns (Nov 30, 2026). Server only.
 *
 * One read of the price-change endpoint for the heatmap universe (the company map's stocks and,
 * since Dec 6 2026, the eleven sector ETFs for the sector map) returns every
 * period the card offers (1D, 1W, 1M, 3M, 6M, YTD, 1Y), so switching periods
 * never calls the provider again. The comma list is tried first (one call when
 * the plan accepts it), then one symbol at a time, 8 in flight, the same way
 * the sector panel reads it (lib/research/sector-detail.js). A symbol the
 * provider has no figure for is left out of that period, never filled in.
 */
import { fetchWithTimeout } from '@/lib/http/fetch-json';
import { HEATMAP_PERIOD_FIELD, HEATMAP_PRICED_SYMBOLS } from '@/lib/research/heatmap-universe';

const FMP_BASE = 'https://financialmodelingprep.com/stable';
const POOL = 8;
const TTL_MS = 10 * 60 * 1000;

let cache = null;

/* FMP writes some class shares with a dash (BRK-B); the card uses a dot. */
const toProvider = (s) => s.replace('.', '-');
const fromProvider = (s) =>
  String(s || '')
    .toUpperCase()
    .replace('-', '.');

async function read(symbolParam, key) {
  const url = `${FMP_BASE}/stock-price-change?symbol=${encodeURIComponent(symbolParam)}&apikey=${encodeURIComponent(key)}`;
  try {
    const res = await fetchWithTimeout(url, { next: { revalidate: 600 } }, 8000);
    if (!res.ok) return { status: res.status, rows: [] };
    const data = await res.json().catch(() => null);
    return { status: res.status, rows: Array.isArray(data) ? data : data ? [data] : [] };
  } catch {
    return { status: 0, rows: [] };
  }
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** { [symbol]: { '1D': pct, '1W': pct, ... } } from provider rows. */
export function shapeReturns(rows) {
  const out = {};
  for (const r of rows || []) {
    const sym = fromProvider(r?.symbol);
    if (!sym) continue;
    const per = {};
    for (const [period, field] of Object.entries(HEATMAP_PERIOD_FIELD)) {
      const v = Number(r?.[field]);
      if (r?.[field] != null && Number.isFinite(v)) per[period] = v;
    }
    if (Object.keys(per).length) out[sym] = per;
  }
  return out;
}

export async function getHeatmapReturns({ now = Date.now() } = {}) {
  if (cache && now - cache.at < TTL_MS) return cache.value;
  const key = process.env.FMP_API_KEY || '';
  if (!key) return { ok: false, reason: 'provider_unconfigured', returns: {} };

  const symbols = HEATMAP_PRICED_SYMBOLS.map(toProvider);
  let rows = [];
  const listed = await read(symbols.join(','), key);
  if (listed.rows.length > 1) rows = listed.rows;
  else {
    const each = await mapLimit(symbols, POOL, async (s) => (await read(s, key)).rows[0] || null);
    rows = each.filter(Boolean);
  }

  const returns = shapeReturns(rows);
  const count = Object.keys(returns).length;
  const value = count
    ? { ok: true, asOf: new Date(now).toISOString(), returns }
    : { ok: false, reason: 'provider_unavailable', returns: {} };
  if (count) cache = { at: now, value };
  return value;
}
