/**
 * Price levels from swing pivots (Sonar 6.7 release remediation, benchmark 04).
 *
 * A descriptive record of where the price turned in the period, not a forecast:
 *
 *   1. Pivots: a confirmed swing high is a bar whose high is the strict maximum of the WING
 *      bars on each side (a swing low: the strict minimum of the lows). The last WING bars
 *      cannot be confirmed yet and are not used.
 *   2. Tolerance: ATR(14), the average true range of the last 14 bars. Pivots whose prices lie
 *      within one ATR of the cluster's running mean form one level.
 *   3. A level's price is the mean of its pivots; its touches are the number of pivots; its
 *      last touch is the latest pivot date.
 *   4. Resistance: levels above the last close; support: levels below it; the nearest two of
 *      each are reported. None above (or below) is reported as none, never invented.
 *
 * Requires real daily highs and lows (validateTechnicalSection's `ohlc`) and at least
 * MIN_LEVEL_BARS bars; otherwise the result is unavailable with the reason. Pure, deterministic.
 */

export const LEVELS_VERSION = 'sonar-levels-1';
export const WING = 5;
export const ATR_WINDOW = 14;
export const MIN_LEVEL_BARS = 60;

const fin = (v) => typeof v === 'number' && Number.isFinite(v);

export function averageTrueRange(bars, n = ATR_WINDOW) {
  if (!Array.isArray(bars) || bars.length < n + 1) return null;
  const tr = [];
  for (let i = bars.length - n; i < bars.length; i += 1) {
    const b = bars[i];
    const pc = bars[i - 1].close;
    tr.push(Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc)));
  }
  return tr.reduce((s, v) => s + v, 0) / tr.length;
}

export function swingPivots(bars, wing = WING) {
  const out = [];
  for (let i = wing; i < bars.length - wing; i += 1) {
    let hi = true;
    let lo = true;
    for (let k = i - wing; k <= i + wing; k += 1) {
      if (k === i) continue;
      if (bars[k].high >= bars[i].high) hi = false;
      if (bars[k].low <= bars[i].low) lo = false;
    }
    if (hi) out.push({ kind: 'high', price: bars[i].high, date: bars[i].date });
    if (lo) out.push({ kind: 'low', price: bars[i].low, date: bars[i].date });
  }
  return out;
}

export function clusterLevels(pivots, tol) {
  const sorted = [...pivots].sort((a, b) => a.price - b.price);
  const levels = [];
  for (const p of sorted) {
    const cur = levels[levels.length - 1];
    const mean = cur ? cur.sum / cur.pivots.length : null;
    if (cur && Math.abs(p.price - mean) <= tol) {
      cur.pivots.push(p);
      cur.sum += p.price;
    } else levels.push({ pivots: [p], sum: p.price });
  }
  return levels.map((l) => ({
    price: l.sum / l.pivots.length,
    touches: l.pivots.length,
    highs: l.pivots.filter((p) => p.kind === 'high').length,
    lows: l.pivots.filter((p) => p.kind === 'low').length,
    lastTouch: l.pivots
      .map((p) => p.date)
      .sort()
      .at(-1),
  }));
}

/** -> { status:'ok', ... } | { status:'unavailable', reason } */
export function priceLevels(section, { ohlc = null } = {}) {
  const bars = Array.isArray(section?.series) ? section.series : [];
  const hasOhlc =
    ohlc ??
    (bars.length > 0 &&
      bars.every((b) => fin(b.high) && fin(b.low) && fin(b.close) && b.high >= b.low));
  if (!hasOhlc)
    return {
      status: 'unavailable',
      reason:
        'Price levels need daily highs and lows; this price history has closing prices only, so no levels are drawn.',
    };
  if (bars.length < MIN_LEVEL_BARS)
    return {
      status: 'unavailable',
      reason: `Price levels need at least ${MIN_LEVEL_BARS} daily bars; this history has ${bars.length}.`,
    };
  const atr = averageTrueRange(bars);
  const pivots = swingPivots(bars);
  if (!atr || !pivots.length)
    return {
      status: 'unavailable',
      reason: 'No confirmed swing high or low in the period, so no levels are drawn.',
    };
  const last = bars[bars.length - 1];
  const levels = clusterLevels(pivots, atr);
  const above = levels
    .filter((l) => l.price > last.close)
    .sort((a, b) => a.price - b.price)
    .slice(0, 2)
    .map((l) => ({ ...l, side: 'resistance', distance: l.price / last.close - 1 }));
  const below = levels
    .filter((l) => l.price < last.close)
    .sort((a, b) => b.price - a.price)
    .slice(0, 2)
    .map((l) => ({ ...l, side: 'support', distance: l.price / last.close - 1 }));
  return {
    status: 'ok',
    version: LEVELS_VERSION,
    close: last.close,
    closeDate: last.date,
    from: bars[0].date,
    atr,
    wing: WING,
    pivots: pivots.length,
    resistance: above,
    support: below,
    periodHigh: Math.max(...bars.map((b) => b.high)),
    periodLow: Math.min(...bars.map((b) => b.low)),
  };
}
