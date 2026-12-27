/**
 * How long the positions might take to sell (Dec 27 2026). Pure arithmetic on past volume.
 *
 * Assumptions, stated with every result: the average of the last 60 sessions' consolidated
 * volume, and a seller who is 10% of each day's volume. It says nothing about the price
 * obtained. A ticker without consolidated volume (a single-exchange feed reports only a small
 * part of trading) is withheld and named.
 */
const r = (x, d = 4) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
export const PARTICIPATION = 0.1;
const WINDOW = 60;
const MIN_DAYS = 40;

/** Average daily shares and dollars from bars with a volume. */
export function volumeStats(bars) {
  const b = (bars || []).slice(-WINDOW).filter((x) => x.volume > 0 && x.close > 0);
  if (b.length < MIN_DAYS) return null;
  return {
    shares: b.reduce((s, x) => s + x.volume, 0) / b.length,
    dollars: b.reduce((s, x) => s + x.volume * x.close, 0) / b.length,
    days: b.length,
  };
}

/** @param {{ positions: {ticker,quantity,value}[], bars: Record<string, object[]>, consolidated: Record<string, boolean> }} input */
export function liquidityStudy({ positions, bars, consolidated = {} }) {
  const invested = positions.reduce((s, p) => s + p.value, 0);
  const rows = [];
  const withheld = [];
  for (const p of positions) {
    const v = consolidated[p.ticker] ? volumeStats(bars[p.ticker]) : null;
    if (!v || !(p.quantity > 0)) {
      withheld.push(p.ticker || p.name);
      continue;
    }
    rows.push({
      ticker: p.ticker,
      weight: r(p.value / invested),
      averageShares: Math.round(v.shares),
      averageDollars: Math.round(v.dollars),
      ofDailyVolume: r(p.quantity / v.shares, 6),
      days: r(p.quantity / (v.shares * PARTICIPATION), 3),
    });
  }
  if (!rows.length) return { status: 'none', reason: 'no consolidated volume', withheld };
  rows.sort((a, b) => b.days - a.days);
  return {
    status: 'ok',
    participation: PARTICIPATION,
    window: WINDOW,
    rows,
    withheld,
    coverage: r(rows.reduce((s, x) => s + x.weight, 0)),
    slow: r(rows.filter((x) => x.days > 1).reduce((s, x) => s + x.weight, 0)),
    longest: rows[0],
  };
}
