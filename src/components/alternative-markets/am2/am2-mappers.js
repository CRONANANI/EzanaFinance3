/**
 * Map the page's fixed illustrative data to shapes the am2 components expect.
 * Nothing here is live market data. Figures the data does not carry (a 7 day
 * change, a market cap for a commodity, a volume) stay missing and read N/A;
 * they are never derived or invented.
 */

/* A commodity row's ticker is the page's own; a watchlist stores the futures symbol. */
const FUTURES = {
  WTI: 'CL=F',
  NATGAS: 'NG=F',
  BRENT: 'BZ=F',
  RBOB: 'RB=F',
  GOLD: 'GC=F',
  SILVER: 'SI=F',
  COPPER: 'HG=F',
  PLAT: 'PL=F',
  WHEAT: 'ZW=F',
  CORN: 'ZC=F',
  SOY: 'ZS=F',
  COFFEE: 'KC=F',
};

/** A row as a watchlist item, or null when a watchlist has no symbol for it. */
export function watchlistAsset(row, isCrypto) {
  if (isCrypto) return { type: 'crypto', ticker: `${row.ticker}USD`, name: row.name };
  const ticker = FUTURES[row.ticker];
  return ticker ? { type: 'commodity', ticker, name: row.name } : null;
}

export function synthesizeSparkline(currentPriceStr, deltaPct, n = 24) {
  const current = parseFloat(String(currentPriceStr).replace(/[$,]/g, '')) || 100;
  const start = current / (1 + deltaPct / 100);
  const points = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const linear = start + (current - start) * t;
    const noise = Math.sin(i * 1.7 + currentPriceStr.length) * Math.abs(current - start) * 0.15;
    points.push(Math.max(0, linear + noise));
  }
  points[n - 1] = current;
  return points;
}

export function parseDelta(changeStr) {
  if (!changeStr) return 0;
  /* Only a percentage is a change ("▲ from 65 last week" is not). */
  if (!String(changeStr).includes('%')) return null;
  const m = String(changeStr).match(/(\d+(\.\d+)?)/);
  if (!m) return 0;
  const num = parseFloat(m[1]);
  /* Down when the line says so with an arrow or a minus sign ("-1.92%" read as a rise until
     Dec 27 2026, so the ticker strip showed falling assets as rising). */
  return /▼|[-−]\s*\d/.test(changeStr) ? -num : num;
}

export function enrichHeadlineMetric(stat) {
  const delta = parseDelta(stat.change);
  return {
    id: stat.id,
    label: stat.label,
    /* The index carries its own code in the price ("CRB: 312.4"); the tile shows the code. */
    value: String(stat.price).replace(/^[A-Z]+:\s*/, ''),
    delta,
    positive: delta == null || delta >= 0,
    sparkline: synthesizeSparkline(stat.price, delta || 0),
    /* The period the data's own change line names ("today", "this week"). */
    period: /week/i.test(stat.change || '') ? 'this week' : 'today',
    note: String(stat.change || '')
      .replace(/^[▲▼\s]+/, '')
      .trim(),
    mood: stat.id === 'fg' ? extractMood(stat.price) : null,
  };
}

function extractMood(priceStr) {
  const parts = String(priceStr).split(/[:—–-]/);
  const num = parseFloat(parts[0]) || 0;
  const label = parts.slice(1).join(' ').trim() || 'Neutral';
  return { num, label };
}

export function enrichPricesRow(row, rank) {
  const deltaPct = parseFloat(String(row.chg).replace(/[%+]/g, '')) || 0;
  const signed = row.pos === false ? -Math.abs(deltaPct) : deltaPct;
  return {
    rank: rank + 1,
    name: String(row.name).replace(/\s*\(.+\)$/, ''),
    ticker: row.ticker || extractTicker(row.name),
    price: row.price,
    chg24h: signed,
    chg7d:
      row.chg7d != null && Number.isFinite(parseFloat(row.chg7d)) ? parseFloat(row.chg7d) : null,
    mcap: row.mcap || 'N/A',
    sparkline: synthesizeSparkline(row.price, signed, 16),
    positive: row.pos !== false,
    tier: row.tier || row.category || 'top',
  };
}

function extractTicker(name) {
  const m = String(name).match(/\(([^)]+)\)/);
  if (m) return m[1];
  return String(name).split(/\s+/)[0].toUpperCase();
}

export function buildMarqueeItems(...sources) {
  const items = [];
  for (const src of sources) {
    if (!Array.isArray(src)) continue;
    for (const s of src) {
      const sym = s.ticker || (s.name ? extractTicker(s.name) : s.id?.toUpperCase() || s.label);
      const delta = typeof s.ch === 'number' ? s.ch : parseDelta(s.change || s.chg || '');
      /* Fear and greed is an index reading, not a price: it stays out. */
      if (s.id === 'fg') continue;
      if (!sym || !s.price) continue;
      if (items.some((it) => it.symbol === sym)) continue;
      items.push({ symbol: sym, price: String(s.price).replace(/^[A-Z]+:\s*/, ''), ch: delta });
    }
  }
  return items.slice(0, 16);
}

export function buildSentimentTopics() {
  return [
    { id: '01', title: 'Bitcoin price direction', posts: 1237, bull: 76 },
    { id: '02', title: 'Oil & OPEC decision', posts: 778, bull: 49 },
    { id: '03', title: 'Gold vs. inflation hedge', posts: 532, bull: 65 },
  ];
}

export function buildWhaleEvents() {
  return [
    {
      addr: '0x7a8…b3f1',
      age: '12m',
      action: 'moved',
      amount: '12,800 BTC',
      target: 'unknown wallet',
    },
    {
      addr: 'bc1q…9k4w',
      age: '47m',
      action: 'sent',
      amount: '24,300 ETH',
      target: 'Coinbase Prime',
    },
    {
      addr: '0x14c…002a',
      age: '1h 12m',
      action: 'deposited',
      amount: '8,500 BTC',
      target: 'Binance',
    },
  ];
}

/** "$1.72T" or "$756B" as a number; null when it is not an amount. */
export function parseAmount(str) {
  const m = String(str ?? '').match(/^\$?([\d,.]+)\s*([KMBT])?$/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ''));
  const unit = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[(m[2] || '').toUpperCase()] || 1;
  return Number.isFinite(n) ? n * unit : null;
}

/** The dollar move behind a 24 hour percent change, precise enough for very small prices. */
export function changeInDollars(priceStr, pct) {
  const price = parseAmount(priceStr);
  if (price == null || !Number.isFinite(pct) || pct <= -100) return 'N/A';
  const abs = Math.abs(price - price / (1 + pct / 100));
  const text =
    abs >= 0.01 || abs === 0
      ? abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : abs.toLocaleString('en-US', { maximumSignificantDigits: 2, maximumFractionDigits: 12 });
  return `${pct > 0 ? '+' : pct < 0 ? '-' : ''}$${text}`;
}

/**
 * Rows for the illustrative chart line: 0% at the start, the asset's own 24 hour change at the
 * end. The two ends are the sample data; the path between them is drawn, not recorded.
 */
export function buildChartRows(pct, n = 60) {
  const rows = [];
  for (let i = 0; i < n; i += 1) {
    const t = i / (n - 1);
    const sway = (Math.sin(i * 0.4) * 0.25 + (Math.cos(i * 0.12) - 1) * 0.15) * (1 - t);
    rows.push({
      at: i === 0 ? 'start' : i === n - 1 ? 'end' : `p${i}`,
      asset: pct * t + Math.abs(pct) * sway,
    });
  }
  rows[0].asset = 0;
  rows[n - 1].asset = pct;
  return rows;
}

/** Rising and falling counts over the listed rows. */
function breadth(rows) {
  const up = rows.filter((r) => r.chg24h > 0).length;
  const down = rows.filter((r) => r.chg24h < 0).length;
  return { icon: 'bi-arrow-down-up', label: 'Rising / falling', value: `${up} / ${down}` };
}

/**
 * Crypto snapshot. Dominance is a coin's market cap over the total market cap the data itself
 * states, never over the sum of the coins listed here. The data has no volume, so none is shown.
 */
export function cryptoSnapshot(stats, rows) {
  const cap = stats.find((s) => s.id === 'mcap');
  const total = parseAmount(cap?.price);
  const share = (ticker) => {
    const own = parseAmount(rows.find((r) => r.ticker === ticker)?.mcap);
    return total && own ? `${((own / total) * 100).toFixed(1)}%` : 'N/A';
  };
  return [
    {
      icon: 'bi-layers',
      label: 'Total market cap',
      value: cap?.price,
      change: parseDelta(cap?.change),
    },
    { icon: 'bi-currency-bitcoin', label: 'BTC dominance', value: share('BTC') },
    { icon: 'bi-pie-chart', label: 'ETH dominance', value: share('ETH') },
    breadth(rows),
    { icon: 'bi-list-ol', label: 'Assets listed', value: String(rows.length) },
  ];
}

export function commoditySnapshot(stats, rows) {
  const best = rows.reduce((a, b) => (b.chg24h > a.chg24h ? b : a));
  const worst = rows.reduce((a, b) => (b.chg24h < a.chg24h ? b : a));
  const crb = stats.find((s) => s.id === 'crb');
  return [
    {
      icon: 'bi-bar-chart-line',
      label: 'CRB index, week',
      value: String(crb?.price || 'N/A').replace(/^CRB:\s*/, ''),
      change: parseDelta(crb?.change),
    },
    { icon: 'bi-arrow-up-right', label: 'Strongest', value: best.name, change: best.chg24h },
    { icon: 'bi-arrow-down-right', label: 'Weakest', value: worst.name, change: worst.chg24h },
    breadth(rows),
    { icon: 'bi-list-ol', label: 'Contracts listed', value: String(rows.length) },
  ];
}

/** Average 24 hour change of each commodity group in the table. */
export function sectorGroups(rows, tabs) {
  return tabs
    .filter((t) => t.id !== 'all')
    .map((t) => {
      const list = rows.filter((r) => r.tier === t.id);
      return {
        id: t.id,
        label: t.label,
        count: list.length,
        up: list.filter((r) => r.chg24h > 0).length,
        average: list.reduce((sum, r) => sum + r.chg24h, 0) / (list.length || 1),
        best: list.reduce((a, b) => (b.chg24h > a.chg24h ? b : a), list[0]),
      };
    })
    .filter((g) => g.count);
}

const ONCHAIN_ICONS = [
  [/address/i, 'bi-people'],
  [/hash/i, 'bi-cpu'],
  [/outflow/i, 'bi-arrow-left-right'],
  [/gas/i, 'bi-fuel-pump'],
  [/stak/i, 'bi-lock'],
  [/tvl/i, 'bi-bank'],
];

/** "28 Gwei (Low)" as a value and its classification. */
export function onchainRows(stats) {
  return stats.map((r) => {
    const m = String(r.value).match(/^(.*?)\s*\(([^)]+)\)$/);
    return {
      icon: ONCHAIN_ICONS.find(([re]) => re.test(r.label))?.[1] || 'bi-dot',
      label: r.label.replace(/ (Addresses|Rate|Outflows|Price)/, (w) => w.toLowerCase()),
      value: m ? m[1] : r.value,
      tag: m ? m[2] : null,
    };
  });
}
