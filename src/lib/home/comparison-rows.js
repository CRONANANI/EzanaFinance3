/**
 * Rows, colours and labels for the portfolio comparison chart, shared by /home and the
 * Dashboard (Dec 27 2026: moved out of the home page unchanged, plus gold and an optional end
 * date). Pure: no React and no imports, so scripts/check-dashboard-redesign.mjs covers it.
 */

const INDEX_COLORS = {
  'S&P 500': '#94928a',
  NASDAQ: '#0e7c4f',
  'Russell 2K': '#7c3aed',
  'Dow Jones': '#d97706',
  VIX: '#ec4899',
  WTI: '#f97316',
  '10Y': '#06b6d4',
  Gold: '#d4a017',
};
export function indexColor(sym) {
  return INDEX_COLORS[sym] || '#6b7280';
}

export const INDEX_API_KEYS = {
  'S&P 500': 'spx',
  NASDAQ: 'ixic',
  'Russell 2K': 'rut',
  'Dow Jones': 'dji',
  VIX: 'vix',
  WTI: 'wti',
  '10Y': 'tnx',
  Gold: 'gold',
};

export function formatTickByRange(at, range) {
  const d = new Date(at);
  if (range === '1D') {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (range === '5D' || range === '1W' || range === '1M') {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  if (range === '3M' || range === '6M') {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

/* ═══ SESSION-ALIGNED CHART ═══
   The mock portfolio is valued every calendar day, index closes only exist
   on trading days, and the old merge matched them by exact date, so an
   index line started on its first session and stopped on its last. Like
   most brokerage and market-data charts, we plot one point per trading
   session (weekends and holidays dropped), carry the last known value
   forward across gaps, and rebase every line to the same anchor (the prior
   close) so they all start at 0%. */
const SESSION_CALENDAR_KEYS = ['spx', 'ixic', 'dji', 'rut'];
const NY_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function nyYmd(at) {
  return NY_DATE.format(new Date(at));
}

function isWeekdayYmd(ymd) {
  const wd = new Date(`${ymd}T12:00:00Z`).getUTCDay();
  return wd !== 0 && wd !== 6;
}

/** Last value on or before `ymd` in ascending [ymd, value] entries. */
export function asOf(entries, ymd) {
  let lo = 0;
  let hi = entries.length - 1;
  let hit = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (entries[mid][0] <= ymd) {
      hit = entries[mid][1];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return hit;
}

export function buildSessionAlignedChart({
  portfolioPoints,
  indexSeries,
  activeKeys,
  extraSeries = [],
  until,
}) {
  // Portfolio: last value per New York calendar day.
  const pfByDay = new Map();
  for (const p of portfolioPoints) {
    if (p?.at && Number.isFinite(p.value)) pfByDay.set(nyYmd(p.at), p.value);
  }
  const pf = [...pfByDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  // Session calendar: equity index trading days (anchor included).
  const sessionSet = new Set();
  for (const key of SESSION_CALENDAR_KEYS) {
    for (const pt of indexSeries[key] || []) {
      const ymd = pt.ymd || pt.date;
      if (ymd) sessionSet.add(ymd);
    }
  }
  let sessions = [...sessionSet].sort();
  // A custom window that ends before today stops there.
  if (until) sessions = sessions.filter((d) => d <= until);
  // Clip the calendar to the portfolio window, keeping one prior session as
  // the anchor, so both share the same left edge.
  if (sessions.length && pf.length) {
    const firstPf = pf[0][0];
    let anchorIdx = -1;
    for (let i = 0; i < sessions.length && sessions[i] <= firstPf; i++) anchorIdx = i;
    if (anchorIdx > 0) sessions = sessions.slice(anchorIdx);
  }
  // No index data at all: fall back to weekdays the portfolio was valued on.
  if (!sessions.length) sessions = pf.map(([d]) => d).filter(isWeekdayYmd);
  if (!sessions.length) return [];

  const lastIdx = sessions.length - 1;
  const firstPfYmd = pf[0]?.[0];
  const pfValueAt = (ymd, i) => {
    if (!pf.length) return null;
    // Newest session carries the newest (live) value, so a weekend or
    // pre-open read ends on the same number as the headline.
    if (i === lastIdx) return pf[pf.length - 1][1];
    const v = asOf(pf, ymd);
    if (v != null) return v;
    // The anchor predates the first valuation only by the session gap.
    if (i === 0 && sessions[1] && firstPfYmd <= sessions[1]) return pf[0][1];
    return null;
  };

  const rows = sessions.map((ymd, i) => ({
    at: `${ymd}T12:00:00Z`,
    label: Date.parse(`${ymd}T12:00:00Z`),
    value: pfValueAt(ymd, i),
  }));

  const pfBase = rows.find((r) => r.value != null)?.value;
  for (const r of rows) {
    if (r.value != null && pfBase > 0) r.portfolio = ((r.value - pfBase) / pfBase) * 100;
  }

  // Extra portfolio or strategy lines (chart series menu): the same
  // carry-forward and anchor rules as every other line.
  for (const { key, points } of extraSeries) {
    const byDay = new Map();
    for (const p of points || []) {
      if (p?.at && Number.isFinite(p.value)) byDay.set(nyYmd(p.at), p.value);
    }
    const vals = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    if (!vals.length) continue;
    let base = null;
    for (const r of rows) {
      const v = asOf(vals, r.at.slice(0, 10));
      if (v == null) continue;
      if (base == null) base = v;
      if (base > 0) r[key] = ((v - base) / base) * 100;
    }
  }

  for (const key of activeKeys) {
    const closes = (indexSeries[key] || [])
      .map((pt) => [pt.ymd || pt.date, pt.close])
      .filter(([d, c]) => d && Number.isFinite(c))
      .sort((a, b) => a[0].localeCompare(b[0]));
    if (!closes.length) continue;
    let base = null;
    for (const r of rows) {
      const c = asOf(closes, r.at.slice(0, 10));
      if (c == null) continue;
      if (base == null) base = c;
      if (base) r[key] = ((c - base) / base) * 100;
    }
  }
  return rows;
}
