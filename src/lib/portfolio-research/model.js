/**
 * Portfolio research model (Dec 6 2026): the pure rules behind the US Equities Portfolio
 * workspace (/company-research, Portfolio view). No I/O. Every figure here comes from the
 * positions, value series and risk report the page loaded; nothing is estimated to fill
 * a gap. See docs/redesigns/us-equities-portfolio/IMPLEMENTATION.md.
 */

export const SOURCES = {
  connected: 'Connected portfolio',
  mock: 'Mock portfolio',
  sample: 'Sample portfolio',
};

export const BENCHMARKS = [
  { value: 'SPY', label: 'S&P 500 (SPY)' },
  { value: 'QQQ', label: 'Nasdaq-100 (QQQ)' },
  { value: 'IWM', label: 'Russell 2000 (IWM)' },
  { value: 'DIA', label: 'Dow Jones (DIA)' },
];

export const PERIODS = ['1M', '3M', '6M', 'YTD', '1Y', 'ALL'];

/* The illustrative positions the tools run on when the reader asks for the sample. They
   are never shown as the reader's own (the page labels them "Sample portfolio"). */
export const SAMPLE_POSITIONS = [
  { ticker: 'AAPL', name: 'Apple', sector: 'Information Technology', value: 22000 },
  { ticker: 'MSFT', name: 'Microsoft', sector: 'Information Technology', value: 18000 },
  { ticker: 'NVDA', name: 'NVIDIA', sector: 'Information Technology', value: 16000 },
  { ticker: 'JPM', name: 'JPMorgan Chase', sector: 'Financials', value: 9000 },
  { ticker: 'BAC', name: 'Bank of America', sector: 'Financials', value: 6000 },
  { ticker: 'UNH', name: 'UnitedHealth', sector: 'Health Care', value: 8000 },
  { ticker: 'LLY', name: 'Eli Lilly', sector: 'Health Care', value: 7000 },
  { ticker: 'AMZN', name: 'Amazon', sector: 'Consumer Discretionary', value: 8000 },
  { ticker: 'XOM', name: 'Exxon Mobil', sector: 'Energy', value: 4000 },
  { ticker: 'NEE', name: 'NextEra Energy', sector: 'Utilities', value: 2000 },
].map((p) => ({ ...p, type: 'equity', quantity: null, price: null, cost: null, asOf: null }));

export const UNCLASSIFIED = 'Unclassified';

const num = (v) => {
  const n = typeof v === 'string' ? Number(v) : v;
  return Number.isFinite(n) ? n : null;
};
const clean = (t) =>
  String(t || '')
    .trim()
    .toUpperCase() || null;

/** Plaid-backed holdings from GET /api/portfolio. Positions without a value are dropped. */
export function positionsFromConnected(portfolio) {
  const rows = Array.isArray(portfolio?.holdings) ? portfolio.holdings : [];
  const out = [];
  for (const h of rows) {
    const quantity = num(h.quantity);
    const price = num(h.price_per_share);
    const value =
      num(h.currentValue) ??
      num(h.total_value) ??
      (quantity != null && price != null ? quantity * price : null);
    if (!(value > 0)) continue;
    out.push({
      ticker: clean(h.ticker_symbol || h.ticker),
      name: h.security_name || h.name || null,
      type: String(h.security_type || h.type || '').toLowerCase() || null,
      quantity,
      price,
      value,
      cost: num(h.cost_basis) || null,
      sector: h.sector || null,
      asOf: h.synced_at || null,
    });
  }
  return mergeByTicker(out);
}

/** Mock portfolio positions (mock_portfolios.portfolio): value at the last recorded price. */
export function positionsFromMock(portfolio, updatedAt = null) {
  const raw = portfolio?.positions;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const out = [];
  for (const [sym, p] of Object.entries(raw)) {
    const quantity = num(p?.qty);
    const price = num(p?.currentPrice) ?? null;
    if (!(quantity > 0) || !(price > 0)) continue;
    const avg = num(p?.avgCost);
    out.push({
      ticker: clean(p?.symbol || sym),
      name: p?.name || null,
      type: String(p?.type || 'stock').toLowerCase(),
      quantity,
      price,
      value: quantity * price,
      cost: avg != null ? quantity * avg : null,
      sector: null,
      asOf: updatedAt,
    });
  }
  return mergeByTicker(out);
}

/** Two lots of one ticker (several accounts) become one row; untickered rows stay apart. */
function mergeByTicker(list) {
  const map = new Map();
  const rest = [];
  for (const p of list) {
    if (!p.ticker) {
      rest.push(p);
      continue;
    }
    const prev = map.get(p.ticker);
    if (!prev) map.set(p.ticker, { ...p });
    else {
      prev.value += p.value;
      prev.quantity =
        prev.quantity != null && p.quantity != null ? prev.quantity + p.quantity : null;
      prev.cost = prev.cost != null && p.cost != null ? prev.cost + p.cost : null;
      if (p.asOf && (!prev.asOf || p.asOf < prev.asOf)) prev.asOf = p.asOf;
    }
  }
  return [...map.values(), ...rest].sort((a, b) => b.value - a.value);
}

/* Name aliases only (one sector, two spellings): company-profile sector names to GICS. */
const GICS_ALIAS = {
  Technology: 'Information Technology',
  Healthcare: 'Health Care',
  'Financial Services': 'Financials',
  'Consumer Cyclical': 'Consumer Discretionary',
  'Consumer Defensive': 'Consumer Staples',
  'Basic Materials': 'Materials',
};
export const gicsName = (s) => (s ? GICS_ALIAS[s] || s : null);

/** The stress-test tables use "Technology" for Information Technology. */
export const stressSector = (s) => (s === 'Information Technology' ? 'Technology' : s);

/** Sector from the classification map (ticker -> GICS sector); missing stays Unclassified. */
export function withSectors(positions, sectorOf = {}) {
  return positions.map((p) => ({
    ...p,
    sector: gicsName(p.sector || (p.ticker && sectorOf[p.ticker]) || null),
  }));
}

/**
 * Snapshot figures from current positions. Gain on cost is labelled as such: it is not a
 * time-weighted return. Concentration uses current weights only.
 */
export function snapshot(positions, cash = 0) {
  const list = positions || [];
  const invested = list.reduce((s, p) => s + p.value, 0);
  const cashValue = Math.max(0, num(cash) || 0);
  const total = invested + cashValue;
  const costed = list.filter((p) => p.cost > 0);
  const costBasis = costed.reduce((s, p) => s + p.cost, 0);
  const costedValue = costed.reduce((s, p) => s + p.value, 0);
  const weights = list.map((p) => (invested > 0 ? p.value / invested : 0));
  const hhi = weights.reduce((s, w) => s + w * w, 0);
  const sorted = [...list].sort((a, b) => b.value - a.value);
  return {
    total,
    invested,
    cash: cashValue,
    count: list.length,
    gainOnCost: costBasis > 0 ? costedValue - costBasis : null,
    gainOnCostPct: costBasis > 0 ? (costedValue - costBasis) / costBasis : null,
    costCoverage: list.length ? costed.length / list.length : 0,
    largest: sorted[0]
      ? {
          ticker: sorted[0].ticker,
          name: sorted[0].name,
          weight: invested > 0 ? sorted[0].value / invested : null,
        }
      : null,
    top5: invested > 0 ? sorted.slice(0, 5).reduce((s, p) => s + p.value, 0) / invested : null,
    effectiveHoldings: hhi > 0 ? 1 / hhi : null,
    oldestPrice: list.reduce((m, p) => (p.asOf && (!m || p.asOf < m) ? p.asOf : m), null),
  };
}

/** Exposure by sector or by holding. Weights are of invested value; Unclassified is a row. */
export function allocation(positions, mode = 'sector') {
  const list = positions || [];
  const invested = list.reduce((s, p) => s + p.value, 0);
  if (!(invested > 0)) return { invested: 0, rows: [], unclassifiedWeight: 0 };
  if (mode === 'holding') {
    return {
      invested,
      rows: [...list]
        .sort((a, b) => b.value - a.value)
        .map((p) => ({
          key: p.ticker || p.name || 'Untickered',
          label: p.ticker || p.name || 'Untickered',
          sub: p.name,
          value: p.value,
          weight: p.value / invested,
          count: 1,
        })),
      unclassifiedWeight: 0,
    };
  }
  const map = new Map();
  for (const p of list) {
    const k = p.sector || UNCLASSIFIED;
    const g = map.get(k) || { key: k, label: k, value: 0, count: 0, holdings: [] };
    g.value += p.value;
    g.count += 1;
    g.holdings.push(p.ticker || p.name);
    map.set(k, g);
  }
  const rows = [...map.values()]
    .map((g) => ({ ...g, weight: g.value / invested }))
    .sort((a, b) => (a.key === UNCLASSIFIED) - (b.key === UNCLASSIFIED) || b.value - a.value);
  const un = map.get(UNCLASSIFIED);
  return { invested, rows, unclassifiedWeight: un ? un.value / invested : 0 };
}

/** Holdings whose ticker, name or sector contains the text. No text, every holding. */
export function matchHoldings(positions, query) {
  const term = String(query || '')
    .trim()
    .toLowerCase();
  if (!term) return positions || [];
  return (positions || []).filter((p) =>
    [p.ticker, p.name, p.sector].filter(Boolean).join(' ').toLowerCase().includes(term),
  );
}

/**
 * Holdings whose recorded price is stale, oldest first by date:
 * { count, total, oldest, sameDay }. `sameDay` is true when they share one price date.
 */
export function stalePrices(positions, isStale) {
  const stale = (positions || []).filter((p) => isStale(p.asOf));
  const days = [...new Set(stale.map((p) => String(p.asOf).slice(0, 10)))].sort();
  return {
    count: stale.length,
    total: (positions || []).length,
    oldest: days[0] || null,
    sameDay: days.length === 1,
  };
}

/** What a set of modeling results was run on, so a later change can be told apart. */
export const holdingsKey = (positions) =>
  (positions || []).map((p) => `${p.ticker || p.name}:${Math.round(p.value)}`).join('|');

/* ── Series ──────────────────────────────────────────────────────── */

const dayOf = (at) => String(at || '').slice(0, 10);

/** First date of a period, from the last observation (YTD = Jan 1 of the last year). */
export function periodStart(lastDay, period) {
  if (!lastDay) return null;
  const d = new Date(`${lastDay}T12:00:00Z`);
  if (period === 'ALL') return null;
  if (period === 'YTD') return `${lastDay.slice(0, 4)}-01-01`;
  const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 }[period];
  if (!months) return null;
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

/** Value points ({at, value}) to daily observations, one per day, sorted, positive only. */
export function cleanSeries(points) {
  const map = new Map();
  for (const p of points || []) {
    const v = num(p?.value ?? p?.v);
    const day = dayOf(p?.at ?? p?.t);
    if (day && v > 0) map.set(day, v);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, value]) => ({ day, value }));
}

/** Candles from /api/market-data/stock-candles to daily closes. */
export function candlesToSeries(candles) {
  return cleanSeries(
    (candles || []).map((c) => ({
      at: Number.isFinite(c?.t) ? new Date(c.t * 1000).toISOString() : c?.date,
      value: c?.close,
    })),
  );
}

/**
 * Portfolio and benchmark as cumulative % change from the first shared day in the period,
 * on the days both have an observation (never raw dollars against an index level).
 */
export function compareSeries(portfolio, benchmark, period = 'ALL') {
  const port = cleanSeries(portfolio.map((p) => ({ at: p.day, value: p.value })));
  if (port.length < 2)
    return { rows: [], from: null, to: null, portfolioPct: null, benchmarkPct: null };
  const start = periodStart(port[port.length - 1].day, period);
  const pIn = port.filter((p) => !start || p.day >= start);
  const bMap = new Map((benchmark || []).map((b) => [b.day, b.value]));
  const shared = pIn.filter((p) => bMap.has(p.day));
  const useBench = shared.length >= 2;
  const base = useBench ? shared : pIn;
  if (base.length < 2)
    return { rows: [], from: null, to: null, portfolioPct: null, benchmarkPct: null };
  const p0 = base[0].value;
  const b0 = useBench ? bMap.get(base[0].day) : null;
  const rows = base.map((p) => ({
    day: p.day,
    value: p.value,
    portfolio: p.value / p0 - 1,
    benchmark: useBench ? bMap.get(p.day) / b0 - 1 : null,
  }));
  const last = rows[rows.length - 1];
  return {
    rows,
    from: rows[0].day,
    to: last.day,
    portfolioPct: last.portfolio,
    benchmarkPct: useBench ? last.benchmark : null,
    benchmarkAligned: useBench,
  };
}

/** Which periods have enough history: the series must reach back to the period start. */
export function availablePeriods(series) {
  const s = cleanSeries((series || []).map((p) => ({ at: p.day, value: p.value })));
  if (s.length < 2) return [];
  const first = s[0].day;
  const last = s[s.length - 1].day;
  return PERIODS.filter((p) => {
    if (p === 'ALL') return true;
    const start = periodStart(last, p);
    return start && first <= start;
  });
}

/** True when a value-series response is real history (never the synthetic placeholder). */
export function isRealSeries(body) {
  if (!body || !Array.isArray(body.points) || body.points.length < 2) return false;
  const src = String(body.source || '');
  if (!src || /synthetic|empty|error|no-portfolio|no-trades/.test(src)) return false;
  return true;
}

/** The series' basis, in words, for the chart and the KPI. */
export function seriesBasis(source, body) {
  if (source === 'mock')
    return {
      label: 'Simulated account value, replayed from your mock trades at daily closes',
      returnKind: 'Simulated return (no external cash flows)',
      partial:
        [
          body?.reconciled === false
            ? 'Your trade log does not fully explain today’s holdings, so treat this history as approximate.'
            : null,
          /tradeprice/.test(String(body?.source || ''))
            ? 'Some days are valued at trade prices where a close was unavailable.'
            : null,
        ]
          .filter(Boolean)
          .join(' ') || null,
    };
  return {
    label: 'Account value from brokerage snapshots, including deposits and withdrawals',
    returnKind: 'Change in account value (includes cash flows; not a time-weighted return)',
    partial: null,
  };
}

/* ── Findings ────────────────────────────────────────────────────── */

const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;

/**
 * Deterministic portfolio observations from the loaded figures. Each one names its numbers
 * and basis; none predicts returns. `ask` is the optional Sonar question (never auto-run).
 */
export function observations({ snap, alloc, risk }) {
  const out = [];
  if (snap?.largest?.weight != null && snap.largest.weight >= 0.15) {
    out.push({
      id: 'largest',
      title: `${snap.largest.ticker} is ${pct(snap.largest.weight)} of invested value`,
      text: `The largest position. The top five holdings are ${pct(snap.top5)} of invested value across ${snap.count} holdings.`,
      basis: 'Current market values',
      ask: `What are the main risks for ${snap.largest.ticker} over the next year?`,
    });
  }
  const top = alloc?.rows?.find((r) => r.key !== UNCLASSIFIED);
  if (top && top.weight >= 0.3) {
    out.push({
      id: 'sector',
      title: `${top.label} is ${pct(top.weight)} of invested value`,
      text: `${top.count} holding${top.count === 1 ? '' : 's'} in one sector: ${top.holdings.slice(0, 5).join(', ')}${top.holdings.length > 5 ? ' and more' : ''}.`,
      basis: 'GICS sector of each holding, current market values',
      ask: `What is driving the ${top.label} sector right now?`,
    });
  }
  if (alloc?.unclassifiedWeight > 0) {
    out.push({
      id: 'unclassified',
      title: `${pct(alloc.unclassifiedWeight)} of invested value has no sector`,
      text: 'These holdings are kept apart rather than assigned a guessed sector.',
      basis: 'Sector reference data',
    });
  }
  if (risk && !risk.empty && Array.isArray(risk.holdings)) {
    const r = [...risk.holdings]
      .filter((h) => Number.isFinite(h.riskShare))
      .sort((a, b) => b.riskShare - a.riskShare)[0];
    if (r && r.riskShare - r.weight >= 0.05) {
      out.push({
        id: 'risk',
        title: `${r.ticker} carries ${pct(r.riskShare)} of portfolio variance`,
        text: `Against a ${pct(r.weight)} weight: its returns move with, and more than, the rest of the portfolio.`,
        basis: `Daily returns ${risk.from} to ${risk.to}, current weights`,
        ask: `Why is ${r.ticker} so volatile relative to my other holdings?`,
      });
    }
    if (Number.isFinite(risk.averageCorrelation) && risk.averageCorrelation >= 0.6) {
      out.push({
        id: 'corr',
        title: `Average pairwise correlation ${risk.averageCorrelation.toFixed(2)}`,
        text: `The holdings tend to move together; the portfolio behaves like about ${risk.effectiveHoldings?.toFixed(1) ?? 'fewer'} equal positions by weight.`,
        basis: `Daily returns ${risk.from} to ${risk.to}`,
      });
    }
  }
  return out.slice(0, 4);
}
