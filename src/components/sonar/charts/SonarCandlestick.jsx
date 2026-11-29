'use client';

/**
 * SonarCandlestick (Sonar 6.7, Nov 29 2026). Daily open, high, low and close bars with an
 * optional volume band, a crosshair readout and keyboard scrubbing. Drawn only from real OHLC
 * observations: the registry and the dashboard grammar refuse a candlestick built from a
 * close-only series (candlestick_without_ohlc), so this component never infers a bar.
 *
 * payload.data = { bars: [{ x, open, high, low, close, volume? }] }
 */
import { useMemo } from 'react';
import { formatFigure } from '@/lib/sonar/presentation/contracts';
import {
  extent,
  finite,
  shortDate,
  useScrub,
  yPct,
  changeOf,
  changeText,
} from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

const VOL_BAND = 18; /* percent of the plot height kept for volume */

export function SonarCandlestick({ payload }) {
  const bars = useMemo(
    () =>
      (payload?.data?.bars || []).filter((b) =>
        ['open', 'high', 'low', 'close'].every((k) => finite(b?.[k]) !== null),
      ),
    [payload],
  );
  const n = bars.length;
  const scrub = useScrub(n);
  const unit = payload?.unit || 'USD';
  const currency = payload?.currency || null;
  const hasVol = bars.some((b) => finite(b.volume) !== null);
  const ext = useMemo(
    () =>
      extent(
        bars.flatMap((b) => [b.low, b.high]),
        0.06,
      ),
    [bars],
  );
  const vMax = hasVol ? Math.max(...bars.map((b) => finite(b.volume) || 0)) || 1 : 1;
  if (n < 2) return null;
  const priceTop = 0;
  const priceH = hasVol ? 100 - VOL_BAND - 4 : 100;
  const y = (v) => priceTop + (yPct(v, ext) / 100) * priceH;
  const slot = 100 / n;
  const bodyW = Math.max(0.25, slot * 0.62);
  const cur = bars[scrub.at];
  const prev = bars[scrub.at - 1];
  const chg = prev ? changeOf(prev.close, cur.close) : null;
  const fmt = (v) => formatFigure(v, unit, { currency });
  const ticks = [0, Math.floor((n - 1) / 2), n - 1];

  return (
    <div className="sdc">
      <div className="sdc-readout" aria-live="polite">
        <span>{shortDate(cur.x)}</span>
        <span>
          O <b>{fmt(cur.open)}</b>
        </span>
        <span>
          H <b>{fmt(cur.high)}</b>
        </span>
        <span>
          L <b>{fmt(cur.low)}</b>
        </span>
        <span>
          C <b>{fmt(cur.close)}</b>
        </span>
        {chg ? (
          <span className={`sdc-chip ${chg.value > 0 ? 'is-good' : chg.value < 0 ? 'is-bad' : ''}`}>
            {changeText(chg)}
          </span>
        ) : null}
        {hasVol && finite(cur.volume) !== null ? (
          <span>
            Vol <b>{formatFigure(cur.volume, null, { compact: true })}</b>
          </span>
        ) : null}
      </div>
      <div
        className="sdc-plot"
        style={{ height: 240 }}
        tabIndex={0}
        role="img"
        aria-label={`${payload?.title || 'Price'} candlestick chart, ${n} sessions from ${shortDate(bars[0].x)} to ${shortDate(bars[n - 1].x)}. Use the arrow keys to read each session.`}
        onKeyDown={scrub.onKeyDown}
        onPointerMove={scrub.onPointer}
        onPointerDown={scrub.onPointer}
        onPointerLeave={scrub.clear}
      >
        <svg
          className="sdc-svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} className="sdc-grid" x1="0" x2="100" y1={priceH * f} y2={priceH * f} />
          ))}
          {bars.map((b, i) => {
            const cx = slot * i + slot / 2;
            const up = b.close >= b.open;
            const top = y(Math.max(b.open, b.close));
            const bot = y(Math.min(b.open, b.close));
            const dim = scrub.index !== null && scrub.index !== i;
            return (
              <g
                key={`${b.x}-${i}`}
                className={`${up ? 'sdc-candle-up' : 'sdc-candle-down'}${dim ? ' sdc-dim' : ''}`}
              >
                <line x1={cx} x2={cx} y1={y(b.high)} y2={y(b.low)} strokeWidth="1" />
                <rect x={cx - bodyW / 2} width={bodyW} y={top} height={Math.max(0.4, bot - top)} />
                {hasVol && finite(b.volume) !== null ? (
                  <rect
                    className="sdc-vol"
                    x={cx - bodyW / 2}
                    width={bodyW}
                    y={100 - (finite(b.volume) / vMax) * VOL_BAND}
                    height={(finite(b.volume) / vMax) * VOL_BAND}
                    stroke="none"
                  />
                ) : null}
              </g>
            );
          })}
        </svg>
        {scrub.index !== null ? (
          <span className="sdc-cross" style={{ left: `${slot * scrub.index + slot / 2}%` }} />
        ) : null}
      </div>
      <div className="sdc-axis" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t}>{shortDate(bars[t].x, { year: t === n - 1 })}</span>
        ))}
      </div>
    </div>
  );
}

export default SonarCandlestick;
