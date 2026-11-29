'use client';

/**
 * SonarGaugeTile (Sonar 6.7, Nov 29 2026). One reading on a stated scale, drawn as a half
 * dial with labelled bands. Adapted from the gas gauge of the Web3 dashboard (slow, standard,
 * fast in gwei). Fits any bounded measure whose scale comes from its definition or its
 * source: RSI (0 to 100, oversold under 30, overbought over 70), network gas price against
 * its recent range, a percentile, a utilisation rate.
 *
 * The scale is never inferred from the value: min and max must be stated, and a reading
 * outside them is refused by the registry rather than clipped.
 *
 * payload.data = { value, min, max, bands?: [{ to, label, tone?: 'good'|'bad'|null }],
 *                  label?, asOf? }
 */
import { formatFigure, num } from '@/lib/sonar/presentation/contracts';
import { fmtAmount, shortDate } from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

const R = 40;
const CX = 50;
const CY = 48;
/** Point on the half dial for fraction f (0 left, 1 right). */
const at = (f) => {
  const a = Math.PI * (1 - f);
  return [CX + R * Math.cos(a), CY - R * Math.sin(a)];
};
const arc = (f0, f1) => {
  const [x0, y0] = at(f0);
  const [x1, y1] = at(f1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${f1 - f0 > 0.5 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/** The band the value falls in (bands are ordered by their upper edge). */
export function bandOf(value, bands = []) {
  return [...bands].sort((a, b) => num(a.to) - num(b.to)).find((b) => value <= num(b.to)) || null;
}

export function SonarGaugeTile({ payload }) {
  const d = payload?.data || {};
  const value = num(d.value);
  const min = num(d.min);
  const max = num(d.max);
  if (value === null || min === null || max === null || !(max > min)) return null;
  const f = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const bands = [...(d.bands || [])]
    .filter((b) => num(b.to) !== null)
    .sort((a, b) => num(a.to) - num(b.to));
  const band = bandOf(value, bands);
  const unit = payload?.unit || null;
  const fmt = (v) => fmtAmount(v, unit, formatFigure, { currency: payload?.currency || null });
  const [nx, ny] = at(f);
  let from = 0;

  return (
    <div className="sdc sdc-tile-body">
      <div
        className="sdc-gauge"
        role="img"
        aria-label={`${d.label || payload?.title || 'Reading'}: ${fmt(value)} on a scale of ${fmt(min)} to ${fmt(max)}${band ? `, ${band.label}` : ''}.`}
      >
        <svg viewBox="0 0 100 56" aria-hidden="true">
          {bands.length ? (
            bands.map((b, i) => {
              const to = Math.min(1, Math.max(0, (num(b.to) - min) / (max - min)));
              const seg = (
                <path
                  key={i}
                  d={arc(from + 0.004, to - 0.004)}
                  className={`sdc-gauge-band${band === b ? ' is-on' : ''}`}
                />
              );
              from = to;
              return seg;
            })
          ) : (
            <path d={arc(0, 1)} className="sdc-gauge-band" />
          )}
          <path d={arc(0, Math.max(0.002, f))} className="sdc-gauge-fill" />
          <circle cx={nx} cy={ny} r="3.2" className="sdc-gauge-knob" />
        </svg>
        <div className="sdc-gauge-read">
          <b className="sdc-mono">{fmt(value)}</b>
          {band ? (
            <span
              className={`sdc-chip ${band.tone === 'good' ? 'is-good' : band.tone === 'bad' ? 'is-bad' : ''}`}
            >
              {band.label}
            </span>
          ) : null}
        </div>
      </div>
      <div className="sdc-axis" aria-hidden="true">
        <span>{fmt(min)}</span>
        {bands.slice(0, -1).map((b) => (
          <span key={b.to}>{fmt(num(b.to))}</span>
        ))}
        <span>{fmt(max)}</span>
      </div>
      {d.asOf ? <p className="sdc-note">As of {shortDate(d.asOf)}</p> : null}
    </div>
  );
}

export default SonarGaugeTile;
