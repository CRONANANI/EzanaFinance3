/**
 * The Dashboard's performance comparison (Dec 27 2026). Pure, tested in
 * scripts/check-dashboard-redesign.mjs.
 *
 * The portfolio line is only ever the member's own record: the replayed trade log of the mock
 * portfolio, or recorded balances of linked accounts. A placeholder series is refused, and the
 * chart then draws the benchmarks alone and says why.
 */
import { INDEX_API_KEYS, buildSessionAlignedChart, indexColor } from '../home/comparison-rows.js';

const fin = (n) => typeof n === 'number' && Number.isFinite(n);
const DAY = 86400000;

/* Nasdaq is lime here, as in the approved wireframe: the Home chart's deep green sits too close
   to the portfolio's emerald when both are on. */
export const BENCHMARKS = [
  { key: INDEX_API_KEYS['S&P 500'], label: 'S&P 500', quote: 'SPY', color: indexColor('S&P 500') },
  { key: INDEX_API_KEYS.NASDAQ, label: 'Nasdaq', quote: 'QQQ', color: '#84cc16' },
  { key: INDEX_API_KEYS.Gold, label: 'Gold', quote: 'GLD', color: indexColor('Gold') },
];

const PERIODS = [
  ['1W', 7],
  ['1M', 30],
  ['3M', 90],
  ['6M', 180],
  ['1Y', 365],
  ['3Y', 1095],
  ['5Y', 1825],
  ['10Y', 3650],
];
const DAYS = Object.fromEntries(PERIODS);

/** The shortest benchmark window that reaches back to `from`. */
export function periodCovering(from, now = Date.now()) {
  const t = +new Date(from);
  if (!Number.isFinite(t)) return 'ALL';
  const age = (now - t) / DAY;
  return PERIODS.find(([, d]) => d >= age)?.[0] ?? 'ALL';
}

/** Sources that are the member's own history. Anything else is not drawn as theirs. */
const OWN = new Set([
  'db',
  'snaptrade_snapshots',
  'trade-replay',
  'trade-replay-tradeprice',
  'no-trades',
]);

export function ownHistory(resp) {
  if (!resp || !OWN.has(resp.source) || resp.reconciled === false) return [];
  return (resp.points || []).filter((p) => fin(p?.value) && Number.isFinite(Date.parse(p?.at)));
}

/** Today's move of the whole portfolio, from its holdings' quotes. Null when any is missing. */
export function dayMove(holdings, currentValue) {
  if (!holdings?.length || !fin(currentValue)) return null;
  if (!holdings.every((h) => fin(h.dayChangeAbs))) return null;
  const abs = holdings.reduce((s, h) => s + h.dayChangeAbs, 0);
  const base = currentValue - abs;
  return base > 0 ? { abs, pct: (abs / base) * 100 } : null;
}

/**
 * 1D: two real readings, the prior close and the latest price. No intraday history is kept,
 * so none is drawn.
 */
export function dayRows(move, benchPct) {
  const start = { at: 'prior' };
  const end = { at: 'latest' };
  if (move) {
    start.portfolio = 0;
    end.portfolio = move.pct;
  }
  for (const b of BENCHMARKS) {
    if (!fin(benchPct?.[b.key])) continue;
    start[b.key] = 0;
    end[b.key] = benchPct[b.key];
  }
  return Object.keys(end).length > 1 ? [start, end] : [];
}

/**
 * Rows for every other range: one per trading session, each line rebased to the same start.
 * `custom` is { start, end } as dates; its end stops every line.
 */
export function comparisonRows({ points, currentValue, custom, indexSeries, now = Date.now() }) {
  let pts = points || [];
  let until;
  let endsToday = true;
  if (custom?.start && custom?.end) {
    const a = +custom.start;
    const b = +custom.end + DAY - 1;
    endsToday = b >= now;
    pts = pts.filter((p) => Date.parse(p.at) >= a && Date.parse(p.at) <= b);
    if (!endsToday) until = isoDay(custom.end);
  }
  if (pts.length && fin(currentValue) && endsToday) {
    pts = [...pts.slice(0, -1), { ...pts[pts.length - 1], value: currentValue }];
  }
  let series = indexSeries || {};
  /* No portfolio line to set the left edge of a custom window: the dates do. */
  if (custom?.start && !pts.length) {
    const from = isoDay(custom.start);
    series = Object.fromEntries(
      Object.entries(series).map(([k, list]) => {
        const i = list.findIndex((p) => (p.ymd || p.date) >= from);
        return [k, i < 0 ? [] : list.slice(Math.max(0, i - 1))];
      }),
    );
  }
  return buildSessionAlignedChart({
    portfolioPoints: pts,
    indexSeries: series,
    activeKeys: BENCHMARKS.map((b) => b.key),
    until,
  });
}

const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Change over the rows on screen, from the same start the chart uses. */
export function rowsChange(rows) {
  const own = (rows || []).filter((r) => fin(r.value) && fin(r.portfolio));
  if (own.length < 2) return null;
  return { abs: own[own.length - 1].value - own[0].value, pct: own[own.length - 1].portfolio };
}

export function lastReading(rows, key) {
  for (let i = (rows || []).length - 1; i >= 0; i -= 1) if (fin(rows[i][key])) return rows[i][key];
  return null;
}

/** True when the range asks for more than the history holds. */
export function startsLate(range, firstAt, now = Date.now()) {
  const days = DAYS[range];
  const t = Date.parse(firstAt);
  return Boolean(days) && Number.isFinite(t) && t > now - (days - 4) * DAY;
}

/** Ranges past the first one that already covers the whole history: they would repeat it. */
export function rangesBeyond(startedAt, now = Date.now()) {
  const t = Date.parse(startedAt);
  if (!Number.isFinite(t)) return [];
  const covering = PERIODS.findIndex(([, d]) => d >= (now - t) / DAY);
  return covering < 0 ? [] : PERIODS.slice(covering + 1).map(([r]) => r);
}
