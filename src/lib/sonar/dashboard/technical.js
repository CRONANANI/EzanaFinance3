/**
 * Sonar 6.7 refinement (Nov 29 2026): the technical-analysis evidence contract for the board.
 *
 * The validated section is the adaptive report's `ohlcv_technical` shape
 * (adaptive/orchestrator.js, built by adaptive/technical.js technicalSnapshot): daily bars
 * with server-computed indicators (sma50, sma200, rsi14). This module only checks that shape;
 * it never computes an indicator, infers a bar or fills a gap. A run that carries a valid
 * section gets the price, volume and RSI card (SonarTechnicalChart); a run without one keeps
 * the existing candlestick (real OHLC) or close-price line, or no chart.
 *
 * Pure and client-safe. Unit-tested in scripts/check-sonar-6-7.mjs.
 */

export const MIN_TECHNICAL_BARS = 30;

const fin = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * -> { ok, reason, bars, ohlc, hasVolume, hasRsi, hasAverages, latestRsi }
 *   ok      at least 30 dated daily bars in time order with finite closes
 *   ohlc    every bar carries a consistent open, high, low and close (high >= max(open, close),
 *           low <= min(open, close)); otherwise the chart draws closes only, never candles
 *   hasRsi  RSI values present and all within 0 to 100 (as computed upstream)
 */
export function validateTechnicalSection(section) {
  const no = (reason) => ({
    ok: false,
    reason,
    bars: 0,
    ohlc: false,
    hasVolume: false,
    hasRsi: false,
    hasAverages: false,
    latestRsi: null,
  });
  const s = section || null;
  if (!s || !Array.isArray(s.series)) return no('No daily price bars in the research evidence.');
  const bars = s.series;
  if (bars.length < MIN_TECHNICAL_BARS) return no(`Fewer than ${MIN_TECHNICAL_BARS} daily bars.`);
  let prev = -Infinity;
  for (const b of bars) {
    const t = Date.parse(b?.date || '');
    if (!Number.isFinite(t)) return no('A bar has no valid date.');
    if (t <= prev) return no('Bars are not in time order or repeat a date.');
    prev = t;
    if (!fin(b.close)) return no('A bar has no closing price.');
  }
  const ohlc = bars.every(
    (b) =>
      fin(b.open) &&
      fin(b.high) &&
      fin(b.low) &&
      b.high >= Math.max(b.open, b.close) &&
      b.low <= Math.min(b.open, b.close),
  );
  const rsiVals = bars.map((b) => b.rsi14).filter((v) => v != null);
  if (rsiVals.some((v) => !fin(v) || v < 0 || v > 100))
    return no('An RSI value is outside 0 to 100.');
  const hasRsi = rsiVals.length > 0;
  return {
    ok: true,
    reason: ohlc ? null : 'Open, high and low are not all reported: closes only, no candles.',
    bars: bars.length,
    ohlc,
    hasVolume: bars.some((b) => fin(b.volume)),
    hasRsi,
    hasAverages: bars.some((b) => fin(b.sma50) || fin(b.sma200)),
    latestRsi: hasRsi ? rsiVals[rsiVals.length - 1] : null,
  };
}

/**
 * The composer candidate for a validated section: a candlestick representation (so the
 * grammar's OHLC rule and the one-price-history redundancy apply) drawn by the technical
 * chart. A close-only section is a time series, never a candlestick.
 */
export function technicalCandidate(section, check = validateTechnicalSection(section)) {
  if (!check.ok) return null;
  return {
    id: 'chart:technical',
    type: 'visual',
    componentId: 'price-technical',
    role: 'primary',
    state: check.ohlc ? 'ready' : 'partial',
    title: `${section.label || section.symbol || 'Price'}: price, volume and RSI`,
    indicators: { rsi: check.hasRsi, volume: check.hasVolume, averages: check.hasAverages },
    vis: {
      id: 'technical',
      type: check.ohlc ? 'candlestick' : 'line',
      title: `${section.label || section.symbol || ''} daily price`.trim(),
      metric: 'price',
      unit: 'USD',
      series: section.series.map((b) =>
        check.ohlc
          ? {
              x: b.date,
              open: b.open,
              high: b.high,
              low: b.low,
              close: b.close,
              volume: b.volume ?? null,
            }
          : { x: b.date, y: b.close },
      ),
    },
    sources: section.adjustment ? [section.adjustment] : [],
    evidenceIds: section.cites || [],
  };
}
