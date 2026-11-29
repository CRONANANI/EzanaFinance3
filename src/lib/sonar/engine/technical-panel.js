/**
 * The technical panel for standard and deep research runs (Nov 29 2026, Sonar 6.7 production
 * hardening).
 *
 * Why it was missing: only the adaptive landing route (runAdaptive B01) loaded daily bars and
 * built the `ohlcv_technical` section. The research engine that serves /sonar standard and
 * deep runs never did, so its board could never show the price, volume and RSI card even for
 * "Is NVIDIA oversold?".
 *
 * This reuses the same retrieval (lib/prices/daily-bars getDailyOhlcv, the provider path the
 * adaptive route already uses; no feature flag, SONAR_PRICE_CONTRACT and SONAR_PRICE_SYNC
 * untouched) and the same indicator code (adaptive/technical.js technicalSnapshot). It adds
 * no calculation of its own:
 *   - bars are the provider's daily sessions (the market calendar is whatever sessions exist;
 *     nothing is filled in), adjustment stated from the source;
 *   - candles only when the bars carry open, high and low (technicalSnapshot capabilities);
 *   - RSI, averages, MACD, ATR and realized volatility only where the history is long enough
 *     (technicalSnapshot returns null otherwise);
 *   - a stale last session (more than five calendar days old) is labelled, not hidden.
 * One bounded provider request per run, with a timeout; never a model call.
 */

import { technicalSnapshot, rsiReading } from '../adaptive/technical.js';
import { classifyTasks } from '../dashboard/tasks.js';

export const TECHNICAL_PANEL_VERSION = 'sonar-technical-panel-1';
const HISTORY_DAYS = 620;
const STALE_DAYS = 5;

const ADJUSTMENT_TEXT = {
  splits: 'Split-adjusted daily bars (not adjusted for dividends).',
  splits_dividends: 'Split- and dividend-adjusted daily bars.',
};

/** Whether a question asks for technical analysis (the dashboard's own theme rules). */
export function wantsTechnical(question) {
  const t = classifyTasks({ question: String(question || '') });
  return t.theme === 'technical';
}

const isoDaysAgo = (now, n) => new Date(now.getTime() - n * 86400000).toISOString().slice(0, 10);

/**
 * -> { status: 'ok', section } | { status: 'unavailable', reason, symbol }
 *    section is the adaptive ohlcv_technical contract the board's TechnicalCard reads.
 */
export async function buildTechnicalPanel({
  ticker,
  label = null,
  now = new Date(),
  getOhlcv,
  ms = 6000,
}) {
  const symbol = String(ticker || '')
    .trim()
    .toUpperCase();
  if (!symbol || typeof getOhlcv !== 'function')
    return { status: 'unavailable', symbol, reason: 'No listed ticker to load daily prices for.' };
  let timer = null;
  const data = await Promise.race([
    Promise.resolve()
      .then(() => getOhlcv(symbol, isoDaysAgo(now, HISTORY_DAYS)))
      .catch(() => null),
    new Promise((r) => {
      timer = setTimeout(() => r(null), ms);
    }),
  ]);
  if (timer) clearTimeout(timer);
  const snap = data?.bars?.length ? technicalSnapshot(data.bars, { windowDays: 260 }) : null;
  if (!snap || (snap.series?.length || 0) < 30)
    return {
      status: 'unavailable',
      symbol,
      reason: `Daily price history for ${symbol} could not be loaded in full, so no price chart or indicator is shown; nothing is estimated in its place.`,
    };
  const L = snap.latest || {};
  const reading = rsiReading(L.rsi14);
  const ageDays = snap.asOf
    ? Math.floor(
        (now.getTime() - new Date(`${String(snap.asOf).slice(0, 10)}T00:00:00Z`).getTime()) /
          86400000,
      )
    : null;
  const stale = ageDays != null && ageDays > STALE_DAYS;
  return {
    status: 'ok',
    section: {
      version: TECHNICAL_PANEL_VERSION,
      symbol,
      label: label && label !== symbol ? `${label} (${symbol})` : symbol,
      asOf: snap.asOf,
      source: data.source || null,
      adjustment:
        ADJUSTMENT_TEXT[data.adjustment] ||
        'Closing prices as provided; adjustment basis not stated.',
      series: snap.series,
      capabilities: snap.capabilities,
      rsi: { value: L.rsi14 ?? null, zone: reading.zone, oversold: 30, overbought: 70 },
      latest: {
        close: L.close ?? null,
        macd: L.macd ?? null,
        macdSignal: L.macdSignal ?? null,
        atr14Pct: L.atr14Pct ?? null,
        realizedVol30Pct: L.realizedVol30Pct ?? null,
      },
      methods: snap.methods || null,
      stale,
      staleNote: stale
        ? `The latest session is ${ageDays} days old (${String(snap.asOf).slice(0, 10)}).`
        : null,
    },
  };
}
