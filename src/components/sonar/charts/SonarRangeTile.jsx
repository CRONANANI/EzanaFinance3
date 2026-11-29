'use client';

/**
 * SonarRangeTile (Sonar 6.7, Nov 29 2026). Where a current value sits inside a stated low to
 * high range, with the distance to each edge. Adapted from the liquidity range card of the Web3
 * dashboard (a concentrated liquidity position's price band, in or out of range). Fits a
 * 52-week trading range, an analyst target range, a DCF valuation range or a liquidity band.
 *
 * A value outside the range is shown as out of range at the nearest edge, never clipped
 * silently; reference marks (a target, a moving average) are drawn only when supplied.
 *
 * payload.data = { low, high, value, lowLabel?, highLabel?, valueLabel?,
 *                  marks?: [{ value, label }], asOf? }
 */
import { formatFigure, num } from '@/lib/sonar/presentation/contracts';
import { fmtAmount, shortDate } from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

export function rangePosition(value, low, high) {
  if (![value, low, high].every((v) => Number.isFinite(v)) || !(high > low)) return null;
  const f = (value - low) / (high - low);
  return {
    f,
    state: f < 0 ? 'below' : f > 1 ? 'above' : 'in',
    toLow: ((value - low) / Math.abs(low || 1)) * 100,
    toHigh: ((high - value) / Math.abs(value || 1)) * 100,
  };
}

export function SonarRangeTile({ payload }) {
  const d = payload?.data || {};
  const low = num(d.low);
  const high = num(d.high);
  const value = num(d.value);
  const pos = rangePosition(value, low, high);
  if (!pos) return null;
  const unit = payload?.unit || null;
  const fmt = (v) => fmtAmount(v, unit, formatFigure, { currency: payload?.currency || null });
  const clamp = (x) => Math.min(100, Math.max(0, x * 100));
  const stateText =
    pos.state === 'in' ? 'In range' : pos.state === 'above' ? 'Above range' : 'Below range';
  const marks = (d.marks || []).filter((m) => num(m.value) !== null);

  return (
    <div className="sdc sdc-tile-body">
      <div className="sdc-readout">
        <span>
          {d.valueLabel || 'Current'} <b>{fmt(value)}</b>
        </span>
        <span className={`sdc-chip ${pos.state === 'in' ? 'is-good' : 'is-bad'}`}>{stateText}</span>
      </div>
      <div
        className="sdc-range"
        role="img"
        aria-label={`${payload?.title || 'Range'}: ${fmt(value)} between ${fmt(low)} and ${fmt(high)}, ${Math.round(pos.f * 100)}% of the way up, ${stateText.toLowerCase()}.`}
      >
        <span className="sdc-range-track" />
        <span className="sdc-range-fill" style={{ width: `${clamp(pos.f)}%` }} />
        {marks.map((m) => {
          const p = rangePosition(num(m.value), low, high);
          return p ? (
            <span
              key={m.label}
              className="sdc-range-mark"
              style={{ left: `${clamp(p.f)}%` }}
              title={`${m.label}: ${fmt(m.value)}`}
            />
          ) : null;
        })}
        <span
          className={`sdc-range-pin${pos.state === 'in' ? '' : ' is-out'}`}
          style={{ left: `${clamp(pos.f)}%` }}
        />
      </div>
      <div className="sdc-range-ends">
        <span>
          <em>{d.lowLabel || 'Low'}</em>
          <b className="sdc-mono">{fmt(low)}</b>
          <span className="sdc-mono">
            {Math.abs(pos.toLow).toFixed(1)}% {pos.toLow >= 0 ? 'above' : 'below'}
          </span>
        </span>
        <span>
          <em>{d.highLabel || 'High'}</em>
          <b className="sdc-mono">{fmt(high)}</b>
          <span className="sdc-mono">
            {Math.abs(pos.toHigh).toFixed(1)}% {pos.toHigh >= 0 ? 'to go' : 'past'}
          </span>
        </span>
      </div>
      {marks.length ? (
        <p className="sdc-note">{marks.map((m) => `${m.label} ${fmt(m.value)}`).join(' · ')}</p>
      ) : null}
      {d.asOf ? <p className="sdc-note">As of {shortDate(d.asOf)}</p> : null}
    </div>
  );
}

export default SonarRangeTile;
