/**
 * Venue providers for the Prediction Markets page. Server only: nothing calls
 * a venue from the browser. Each function normalizes the upstream shape into
 * a plain domain object and fails to null (unreachable) or [] (no data), so
 * routes can tell an outage from an empty answer.
 *
 * Upstreams, all public and keyless:
 *   Polymarket data   data-api.polymarket.com/v2/prices-history (price history;
 *                     Dec 16 2026: the CLOB prices-history endpoint began
 *                     answering 4xx to every request and emptied the Price
 *                     Chart and sparklines, so it is now only a fallback)
 *   Polymarket CLOB   clob.polymarket.com/prices-history (fallback)
 *   Polymarket data   data-api.polymarket.com/v2/leaderboard, /v2/positions
 *                     (Dec 2026: Polymarket retired Data API v1, which
 *                     answered 4xx and emptied the Top Traders card; v2
 *                     wraps rows in { data, pagination } and uses
 *                     snake_case fields. v2 leaderboard volume is in
 *                     shares, not USDC.)
 *   Kalshi trade API  external-api.kalshi.com/trade-api/v2/.../candlesticks
 *   Kalshi social     api.elections.kalshi.com/v1/social/leaderboard
 *                     (undocumented; values are returned raw, unit unconfirmed)
 */

const CLOB = 'https://clob.polymarket.com';
const PM_DATA = 'https://data-api.polymarket.com';
const KALSHI_TRADE = 'https://external-api.kalshi.com/trade-api/v2';
const KALSHI_SOCIAL = 'https://api.elections.kalshi.com/v1/social';
const TIMEOUT = 10_000;

/* Range → upstream resolution. Polymarket: interval + fidelity (minutes).
   Kalshi: lookback + period_interval (1, 60 or 1440 minutes). */
export const RANGES = {
  '1d': { ms: 86400000, poly: { interval: '1d', fidelity: 15, bucket: 900 }, kalshi: 60 },
  '1w': { ms: 7 * 86400000, poly: { interval: '1w', fidelity: 60, bucket: 3600 }, kalshi: 60 },
  '1m': {
    ms: 30 * 86400000,
    poly: { interval: '1m', fidelity: 360, bucket: 21600 },
    kalshi: 1440,
  },
  all: {
    ms: 730 * 86400000,
    poly: { interval: 'max', fidelity: 1440, bucket: 86400 },
    kalshi: 1440,
  },
};

const num = (v) => {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const unit = (v) => {
  const x = num(v);
  return x != null && x >= 0 && x <= 1 ? x : null;
};

async function getJson(url) {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!res.ok) return { ok: false, status: res.status, data: null };
    return { ok: true, status: res.status, data: await res.json() };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

/**
 * Polymarket YES price history from Data API v2: [{ t (ms), p }], or null when
 * the endpoint is unreachable. v2 pages oldest-first in a { data, pagination }
 * envelope; at these bucket widths one page holds the whole range, and the
 * cursor is followed for at most four pages as a guard.
 */
async function polymarketHistoryV2(tokenId, r) {
  const out = [];
  let cursor = null;
  for (let page = 0; page < 4; page += 1) {
    const qs = new URLSearchParams({
      token_id: String(tokenId),
      interval: r.poly.interval,
      bucket_seconds: String(r.poly.bucket),
    });
    if (cursor) qs.set('cursor', cursor);
    const res = await getJson(`${PM_DATA}/v2/prices-history?${qs}`);
    if (!res.ok) return page === 0 ? null : out;
    const rows = Array.isArray(res.data?.data) ? res.data.data : [];
    for (const h of rows) {
      const t = num(h.timestamp);
      const p = unit(h.price);
      if (t != null && p != null) out.push({ t: Math.round(t * 1000), p });
    }
    cursor = res.data?.pagination?.has_more ? res.data.pagination.next_cursor : null;
    if (!cursor) break;
  }
  return out;
}

/** Legacy CLOB price history, kept as a fallback for Data API v2. */
async function polymarketHistoryClob(tokenId, r) {
  const qs = new URLSearchParams({
    market: String(tokenId),
    interval: r.poly.interval,
    fidelity: String(r.poly.fidelity),
  });
  const res = await getJson(`${CLOB}/prices-history?${qs}`);
  if (!res.ok) return null;
  const hist = Array.isArray(res.data?.history) ? res.data.history : [];
  return hist
    .map((h) => ({ t: Math.round(num(h.t) * 1000), p: unit(h.p) }))
    .filter((h) => Number.isFinite(h.t) && h.p != null);
}

/** Polymarket YES price history: [{ t (ms), p }] or null when unreachable. */
export async function polymarketHistory(tokenId, range = '1w') {
  if (!tokenId) return [];
  const r = RANGES[range] || RANGES['1w'];
  const v2 = await polymarketHistoryV2(tokenId, r);
  if (v2 != null && v2.length) return v2;
  const clob = await polymarketHistoryClob(tokenId, r);
  if (clob != null) return clob;
  return v2;
}

/** Kalshi ticker parts from an index market id ('kalshi:KXSB-27-GB'). */
export function kalshiTicker(marketId) {
  const ticker = String(marketId || '').replace(/^kalshi:/, '');
  const series = ticker.split('-')[0];
  return ticker && series ? { ticker, series } : null;
}

/**
 * Kalshi candles: { points: [{ t, p }], volume: [{ t, v }] } (volume in
 * contracts per period) or null when unreachable. A period with no trade
 * takes the bid/ask midpoint, so the line does not drop to zero.
 */
export async function kalshiHistory(marketId, range = '1w', now = Date.now()) {
  const k = kalshiTicker(marketId);
  if (!k) return { points: [], volume: [] };
  const r = RANGES[range] || RANGES['1w'];
  const qs = new URLSearchParams({
    start_ts: String(Math.floor((now - r.ms) / 1000)),
    end_ts: String(Math.floor(now / 1000)),
    period_interval: String(r.kalshi),
  });
  const res = await getJson(
    `${KALSHI_TRADE}/series/${encodeURIComponent(k.series)}/markets/${encodeURIComponent(k.ticker)}/candlesticks?${qs}`,
  );
  if (!res.ok) return null;
  const candles = Array.isArray(res.data?.candlesticks) ? res.data.candlesticks : [];
  const points = [];
  const volume = [];
  for (const c of candles) {
    const t = num(c.end_period_ts);
    if (t == null) continue;
    const close = unit(c.price?.close_dollars);
    const bid = unit(c.yes_bid?.close_dollars);
    const ask = unit(c.yes_ask?.close_dollars);
    const mid = bid != null && ask != null && ask >= bid ? (bid + ask) / 2 : null;
    const p = close ?? mid;
    if (p != null) points.push({ t: t * 1000, p: Math.round(p * 1e4) / 1e4 });
    volume.push({ t: t * 1000, v: Math.round(num(c.volume_fp) ?? 0) });
  }
  return { points, volume };
}

export const PM_WINDOWS = { day: 'day', week: 'week', month: 'month', all: 'all' };

const pmRows = (data) => (Array.isArray(data?.data) ? data.data : []);

/**
 * Polymarket leaderboard rows (Data API v2), or null when unreachable.
 * `category` is a lower-case Polymarket category ('politics', 'sports', ...).
 * A category Polymarket rejects (400) falls back to the overall board, and
 * the result says so (`category: null`), so the page never claims a filter
 * it could not apply. pnl is USDC over the window; volume is shares traded
 * (both sides), as v2 publishes it.
 */
export async function polymarketLeaderboard({
  window = 'week',
  by = 'pnl',
  category = null,
  limit = 10,
} = {}) {
  const ask = async (cat) => {
    const qs = new URLSearchParams({
      time_period: PM_WINDOWS[window] || 'week',
      sort_by: by === 'vol' ? 'VOLUME' : 'PNL',
      limit: String(limit),
    });
    if (cat) qs.set('category', cat);
    return getJson(`${PM_DATA}/v2/leaderboard?${qs}`);
  };
  let applied = category ? String(category).toLowerCase() : null;
  let res = await ask(applied);
  if (!res.ok && applied && res.status === 400) {
    applied = null;
    res = await ask(null);
  }
  if (!res.ok) return null;
  const rows = pmRows(res.data)
    .slice(0, limit)
    .map((r, i) => {
      const wallet = typeof r.user_id === 'string' ? r.user_id : null;
      const name = typeof r.user_name === 'string' ? r.user_name.trim() : '';
      return {
        rank: num(r.rank) || i + 1,
        wallet,
        name: name && name.toLowerCase() !== String(wallet).toLowerCase() ? name : null,
        xHandle: r.x_username ? String(r.x_username).replace(/^@/, '') : null,
        verified: Boolean(r.verified),
        image:
          typeof r.profile_image === 'string' && /^https:\/\//.test(r.profile_image)
            ? r.profile_image
            : null,
        pnl: num(r.pnl),
        volumeShares: num(r.volume),
      };
    });
  return { rows, category: applied };
}

/**
 * Kalshi leaderboard (30-day window; Kalshi returns nothing for shorter ones),
 * or null when unreachable. `value` is the raw number Kalshi publishes.
 */
export async function kalshiLeaderboard({ by = 'pnl', limit = 10 } = {}) {
  const qs = new URLSearchParams({
    metric_name: by === 'vol' ? 'volume' : 'projected_pnl',
    limit: String(limit),
    since_day_before: '30',
  });
  const res = await getJson(`${KALSHI_SOCIAL}/leaderboard?${qs}`);
  if (!res.ok) return null;
  const list = Array.isArray(res.data?.rank_list) ? res.data.rank_list : [];
  return list.slice(0, limit).map((r, i) => ({
    rank: num(r.rank) ?? i + 1,
    name: r.is_anonymous ? null : r.nickname ? String(r.nickname) : null,
    value: num(r.value),
  }));
}

/**
 * A trader's largest open Polymarket positions (Data API v2, by current
 * value, at least one share held), or null when unreachable.
 */
export async function polymarketPositions(wallet, limit = 3) {
  const qs = new URLSearchParams({
    user: wallet,
    status: 'OPEN',
    sort_by: 'CURRENT_VALUE',
    sort_direction: 'DESC',
    filter_type: 'TOKENS',
    filter_amount: '1',
    limit: String(limit),
  });
  const res = await getJson(`${PM_DATA}/v2/positions?${qs}`);
  if (!res.ok) return null;
  return pmRows(res.data)
    .slice(0, limit)
    .map((p) => ({
      title: String(p.title || ''),
      side: String(p.outcome || ''),
      size: num(p.current_size),
      avgPrice: unit(p.avg_price),
      curPrice: unit(p.current_price),
      value: num(p.current_value),
      asset: p.token_id ? String(p.token_id) : null,
      oppositeAsset: p.opposite_token_id ? String(p.opposite_token_id) : null,
      outcomeIndex: num(p.outcome_index),
    }));
}
