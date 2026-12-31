/**
 * Watchlist Market Monitor (Nov 2026): pure helpers for the page. Insights
 * are always calculated from the active list, class and live quotes; nothing
 * here is sample data. Tested by scripts/check-watchlist-monitor.mjs.
 */
import {
  ASSET_CLASSES,
  CLASS_BY_ID,
  classIdOfType,
  displayTicker,
} from '@/lib/watchlist/asset-classes';

const LOCALE = 'en-US';
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

/** $1,234.56 (sub-dollar crypto keeps 4 decimals) */
export function fmtUSD(v) {
  if (!isNum(v)) return 'N/A';
  const digits = Math.abs(v) > 0 && Math.abs(v) < 1 ? 4 : 2;
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString(LOCALE, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

/** +1.23% / -4.27% */
export const fmtSignedPct = (v) =>
  isNum(v) ? `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(2)}%` : 'N/A';

/** "up" | "down" | "flat" */
/** +$2.15 / -$0.40; N/A without a number. */
export const fmtSignedUSD = (v) =>
  isNum(v) ? `${v > 0 ? '+' : v < 0 ? '-' : ''}${fmtUSD(Math.abs(v))}` : 'N/A';

export const signOf = (v) => (!isNum(v) || v === 0 ? 'flat' : v > 0 ? 'up' : 'down');

/** 10:24 AM in the viewer's local time. */
export function fmtTime(v) {
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' });
}

/** Market-cap bucket label from a dollar value. */
export function capBucket(marketCap) {
  if (!isNum(marketCap) || marketCap <= 0) return null;
  if (marketCap >= 200e9) return 'Mega cap';
  if (marketCap >= 10e9) return 'Large cap';
  if (marketCap >= 2e9) return 'Mid cap';
  if (marketCap >= 300e6) return 'Small cap';
  return 'Micro cap';
}

/* ------------------------------------------------------------------ */
/* Items                                                               */
/* ------------------------------------------------------------------ */

/**
 * One list's items for a class, starred first (most recently starred on top),
 * then in the order they were added. Quotes are merged in from `quotes`
 * ({ SYMBOL: { price, changePct, change } }).
 */
export function itemsForClass(list, classId, quotes = {}) {
  const cls = CLASS_BY_ID[classId];
  if (!list || !cls) return [];
  return (list.stocks || [])
    .filter((i) => classIdOfType(i.type) === classId)
    .map((i) => {
      const q = quotes[String(i.ticker).toUpperCase()] || null;
      return {
        ...i,
        price: q && isNum(q.price) ? q.price : null,
        changePct: q && isNum(q.changePct) ? q.changePct : null,
        /* Day change in dollars, only when the quote carries a finite one. */
        change: q && isNum(q.change) ? q.change : null,
      };
    })
    .sort((a, b) => {
      const sa = a.starredAt ? Date.parse(a.starredAt) : 0;
      const sb = b.starredAt ? Date.parse(b.starredAt) : 0;
      if (sa !== sb) return sb - sa;
      return (Date.parse(a.createdAt || 0) || 0) - (Date.parse(b.createdAt || 0) || 0);
    });
}

/** Count of items per class in a list, for the tabs. */
export function classCounts(list) {
  const out = Object.fromEntries(ASSET_CLASSES.map((c) => [c.id, 0]));
  for (const i of list?.stocks || []) out[classIdOfType(i.type)] += 1;
  return out;
}

/* ------------------------------------------------------------------ */
/* Insights                                                            */
/* ------------------------------------------------------------------ */

/**
 * Breadth, biggest mover, worst performer and sector concentration for the
 * items shown. Items without a quote are left out of the price stats.
 * Sector concentration only for classes with sectors (stocks).
 */
export function computeInsights(items, classId) {
  const priced = (items || []).filter((i) => isNum(i.changePct));
  const up = priced.filter((i) => i.changePct > 0).length;
  const down = priced.filter((i) => i.changePct < 0).length;
  const sorted = [...priced].sort((a, b) => b.changePct - a.changePct);

  let sector = null;
  if (classId === 'stocks') {
    const counts = new Map();
    let withSector = 0;
    for (const i of items || []) {
      if (!i.sector) continue;
      withSector += 1;
      counts.set(i.sector, (counts.get(i.sector) || 0) + 1);
    }
    if (withSector > 0) {
      const [name, n] = [...counts.entries()].sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      )[0];
      sector = {
        name,
        count: n,
        total: (items || []).length,
        pct: (n / (items || []).length) * 100,
      };
    }
  }

  return {
    total: (items || []).length,
    priced: priced.length,
    breadthPct: priced.length ? (up / priced.length) * 100 : null,
    up,
    down,
    best: sorted[0] || null,
    worst: sorted.length > 1 ? sorted[sorted.length - 1] : null,
    sector,
  };
}

/* ------------------------------------------------------------------ */
/* URL state                                                           */
/* ------------------------------------------------------------------ */

export const RANGES = ['1D', '1W', '1M', '3M', '6M', '1Y', '5Y', 'ALL'];

/** ?class=stocks&symbol=AAPL&range=1M&list=<id> -> state (unknown values fall back). */
export function readUrlState(searchParams) {
  const get = (k) => (searchParams?.get ? searchParams.get(k) : null);
  const cls = get('class');
  const range = (get('range') || '').toUpperCase();
  return {
    classId: CLASS_BY_ID[cls] ? cls : 'stocks',
    symbol: get('symbol') ? String(get('symbol')).toUpperCase() : null,
    range: RANGES.includes(range) ? range : range === 'MAX' ? 'ALL' : '1M',
    listId: get('list') || null,
  };
}

/** The query string for a state, dropping defaults. */
export function writeUrlState(base, { classId, symbol, range, listId }) {
  const sp = new URLSearchParams(base?.toString?.() || '');
  const set = (k, v, dflt) => (v && v !== dflt ? sp.set(k, v) : sp.delete(k));
  set('class', classId, 'stocks');
  set('symbol', symbol, null);
  set('range', range, '1M');
  set('list', listId, null);
  return sp.toString();
}

/* ------------------------------------------------------------------ */
/* Market Monitor 2.0: securities table, signals                       */
/* ------------------------------------------------------------------ */

/** A day move at or over this percent is a "big move" (same threshold as the alerts). */
export const BIG_MOVE_PCT = 5;
export const PAGE_SIZE = 25;

export const SORT_KEYS = ['ticker', 'name', 'price', 'changePct'];

/**
 * Sort table rows. No key keeps the order given (starred first, then as
 * added). Rows with no value for the column always sink to the bottom.
 */
export function sortItems(items, key, dir = 'asc') {
  const list = [...(items || [])];
  if (!SORT_KEYS.includes(key)) return list;
  const sign = dir === 'desc' ? -1 : 1;
  const text = key === 'ticker' || key === 'name';
  const get = (i) =>
    key === 'ticker' ? displayTicker(i.ticker || '') : key === 'name' ? i.name || '' : i[key];
  return list.sort((a, b) => {
    const x = get(a);
    const y = get(b);
    const xMissing = text ? !x : !isNum(x);
    const yMissing = text ? !y : !isNum(y);
    if (xMissing || yMissing) return xMissing === yMissing ? 0 : xMissing ? 1 : -1;
    return text ? sign * String(x).localeCompare(String(y)) : sign * (x - y);
  });
}

/** Search (ticker, display ticker or name), starred only, smart-added only. */
export function filterItems(items, { q = '', starredOnly = false, smartOnly = false } = {}) {
  const s = String(q).trim().toLowerCase();
  return (items || []).filter((i) => {
    if (starredOnly && !i.starredAt) return false;
    if (smartOnly && i.addedBy !== 'smart') return false;
    if (!s) return true;
    return `${i.ticker} ${displayTicker(i.ticker || '')} ${i.name || ''}`.toLowerCase().includes(s);
  });
}

/** One page of rows plus the numbers for "Showing 1 to 25 of 40". */
export function paginate(items, page = 1, size = PAGE_SIZE) {
  const total = (items || []).length;
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(pages, Math.max(1, Math.round(Number(page)) || 1));
  const start = (p - 1) * size;
  return {
    rows: (items || []).slice(start, start + size),
    page: p,
    pages,
    total,
    from: total ? start + 1 : 0,
    to: Math.min(total, start + size),
  };
}

/** Items whose day move is at or over the big-move threshold, biggest first. */
export function bigMoves(items, threshold = BIG_MOVE_PCT) {
  return (items || [])
    .filter((i) => isNum(i.changePct) && Math.abs(i.changePct) >= threshold)
    .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
}

/** The label a row shows under "Added": the stored reason, never one made up here. */
export function addedLabel(item) {
  if (item?.addedBy !== 'smart') return { smart: false, text: 'Manual' };
  return { smart: true, text: item.addedReason || 'Added by a smart watchlist' };
}

/** A starting question for Sonar about an item; the user can edit it before sending. */
export function sonarPrompt(item) {
  if (!item) return '';
  if (item.type === 'politician')
    return `What has ${item.name || 'this member'} traded recently, and which sectors stand out?`;
  const who =
    item.name && item.name !== item.ticker
      ? `${item.name} (${displayTicker(item.ticker)})`
      : displayTicker(item.ticker);
  return `What are the biggest risks and catalysts for ${who} over the next 12 months?`;
}

/**
 * Composition of the tracked stocks by sector, by count (Dec 27 2026). A watchlist is not a
 * portfolio: nothing here is weighted by money. Names with no sector on record are their own
 * slice, so the shares are of every tracked stock. Null when no name has a sector.
 */
export function sectorComposition(items, maxNamed = 4) {
  const list = items || [];
  const counts = new Map();
  for (const i of list) if (i.sector) counts.set(i.sector, (counts.get(i.sector) || 0) + 1);
  if (!counts.size) return null;
  const named = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const slices = named.slice(0, maxNamed).map(([label, count]) => ({ key: label, label, count }));
  const rest = named.slice(maxNamed).reduce((sum, [, n]) => sum + n, 0);
  if (rest) slices.push({ key: 'other', label: 'Other sectors', count: rest, neutral: 'other' });
  const classified = named.reduce((sum, [, n]) => sum + n, 0);
  const missing = list.length - classified;
  if (missing)
    slices.push({ key: 'unclassified', label: 'Unclassified', count: missing, neutral: 'cash' });
  return {
    total: list.length,
    classified,
    slices: slices.map((x) => ({ ...x, pct: Math.round((x.count / list.length) * 100) })),
  };
}

/** The most assets one list chart reads, so opening a long list stays quick. */
export const LIST_CHART_MAX = 40;

/**
 * A whole list as one line (Dec 31 2026): every asset counts the same. Each step is the average
 * of the assets' own moves since the step before, chained from 100, so a costly share does not
 * outweigh a cheap one and an asset that listed part-way joins from its second close. An asset
 * without a price on a day keeps its last one. With a benchmark the line keeps to its trading
 * days, so a coin's weekend is part of Monday. Returns candles for assetChartRows().
 */
export function basketCandles(series, bench = []) {
  const dayOf = (t) => Math.floor(t / 86400) * 86400;
  const lists = (series || [])
    .map((candles) =>
      (candles || [])
        .map((c) => ({ t: Number(c.t), label: c.label, price: Number(c.price) }))
        .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.price) && c.price > 0)
        .sort((a, b) => a.t - b.t),
    )
    .filter((l) => l.length);
  if (!lists.length) return [];
  /* Minutes only when every asset has them; otherwise all meet on the day. */
  const intraday = lists.every((l) => l.length > 1 && dayOf(l[0].t) === dayOf(l[1].t));
  const at = (t) => (intraday ? t : dayOf(t));
  const labels = new Map();
  const prices = lists.map((l) => {
    const m = new Map();
    for (const c of l) {
      m.set(at(c.t), c.price);
      if (!labels.has(at(c.t))) labels.set(at(c.t), c.label);
    }
    return m;
  });
  let times = [...labels.keys()].sort((a, b) => a - b);
  if (!intraday && bench.length) {
    const open = new Set(bench.map((b) => dayOf(Number(b.t))));
    const lastOpen = Math.max(...open);
    const kept = times.filter((t) => open.has(t) || t > lastOpen);
    if (kept.length) times = kept;
  }
  /* Each asset's price at every step: its last one on or before it. */
  const all = [...labels.keys()].sort((a, b) => a - b);
  const steps = prices.map((m) => {
    const out = [];
    let price = null;
    let i = 0;
    for (const t of times) {
      while (i < all.length && all[i] <= t) {
        price = m.get(all[i]) ?? price;
        i += 1;
      }
      out.push(price);
    }
    return out;
  });
  let level = 100;
  return times.map((t, i) => {
    if (i) {
      const moves = steps.filter((p) => p[i - 1] != null).map((p) => p[i] / p[i - 1] - 1);
      if (moves.length) level *= 1 + moves.reduce((sum, x) => sum + x, 0) / moves.length;
    }
    return { t, label: labels.get(t), price: level };
  });
}

/** The plain average of today's moves over the items that have one. */
export function averageDayMove(items) {
  const moves = (items || []).map((i) => i.changePct).filter(isNum);
  return moves.length
    ? { pct: moves.reduce((sum, x) => sum + x, 0) / moves.length, count: moves.length }
    : null;
}

/**
 * Rows for the asset chart: percent from the first close of the window, for the asset and (when
 * given) the benchmark, so the two are compared from one start and never on raw prices. The
 * closes behind each percentage ride along for the tooltip. Daily closes join on the trading
 * day; intraday points join on time, because a whole session shares one date.
 */
export function assetChartRows(candles, bench = []) {
  const clean = (list) =>
    (list || [])
      .map((c) => ({ t: Number(c.t), label: c.label, price: Number(c.price) }))
      .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.price) && c.price > 0)
      .sort((a, b) => a.t - b.t);
  const own = clean(candles);
  if (!own.length) return [];
  const idx = clean(bench);
  const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
  const intraday = own.length > 1 && day(own[0].t) === day(own[1].t);
  const byDay = new Map(idx.map((b) => [day(b.t), b.price]));
  let k = 0;
  const benchAt = (t) => {
    if (!intraday) return byDay.get(day(t)) ?? null;
    while (k + 1 < idx.length && idx[k + 1].t <= t) k += 1;
    return idx[k] && idx[k].t <= t && t - idx[k].t <= 3600 ? idx[k].price : null;
  };
  let base = null;
  return own.map((c) => {
    const close = benchAt(c.t);
    if (base == null && close != null) base = close;
    return {
      at: String(c.t),
      label: c.label,
      price: c.price,
      asset: (c.price / own[0].price - 1) * 100,
      ...(close != null ? { benchClose: close, bench: (close / base - 1) * 100 } : null),
    };
  });
}
