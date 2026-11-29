'use client';

/**
 * SonarMirroredFlow (Sonar 6.7, Nov 29 2026). Two opposing flows in one unit drawn above and
 * below a shared baseline per period: purchases against sales, inflows against outflows,
 * awards against de-obligations. Adapted from the mirrored session waves of the Analytics
 * dashboard and the cash-flow waves of the Finance dashboard, as bars rather than smoothed
 * waves so each period's figure is exact. The net per period is shown in the readout.
 *
 * Both flows are magnitudes (non-negative, same unit); the grammar refuses anything else
 * (mirrored_negative_values, incompatible_units).
 *
 * payload.data = { points: [{ x, up, down }], upLabel, downLabel }
 */
import { useMemo } from 'react';
import { formatFigure } from '@/lib/sonar/presentation/contracts';
import { finite, shortDate, useScrub } from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

export function SonarMirroredFlow({ payload }) {
  const d = payload?.data || {};
  const pts = useMemo(() => d.points || [], [d.points]);
  const n = pts.length;
  const scrub = useScrub(n);
  const max = useMemo(
    () => Math.max(1e-9, ...pts.flatMap((p) => [finite(p.up) || 0, finite(p.down) || 0])),
    [pts],
  );
  if (n < 2) return null;
  const unit = payload?.unit || null;
  const fmt = (v) => formatFigure(v, unit, { currency: payload?.currency || null, compact: true });
  const upLabel = d.upLabel || 'Inflow';
  const downLabel = d.downLabel || 'Outflow';
  const cur = pts[scrub.at];
  const net = finite(cur.up) !== null && finite(cur.down) !== null ? cur.up - cur.down : null;
  const totUp = pts.reduce((s, p) => s + (finite(p.up) || 0), 0);
  const totDown = pts.reduce((s, p) => s + (finite(p.down) || 0), 0);
  const slot = 100 / n;
  const w = Math.max(0.4, slot * 0.66);
  const half = 48;

  return (
    <div className="sdc">
      <div className="sdc-readout" aria-live="polite">
        <span>{shortDate(cur.x)}</span>
        <span className="sdc-key">
          <i className="sdc-pip sdc-s1" aria-hidden="true" />
          {upLabel} <b>{fmt(cur.up)}</b>
        </span>
        <span className="sdc-key">
          <i className="sdc-pip sdc-s3" aria-hidden="true" />
          {downLabel} <b>{fmt(cur.down)}</b>
        </span>
        {net !== null ? (
          <span className="sdc-chip">
            Net {net >= 0 ? '+' : '−'}
            {fmt(Math.abs(net))}
          </span>
        ) : null}
      </div>
      <div
        className="sdc-plot"
        style={{ height: 220 }}
        tabIndex={0}
        role="img"
        aria-label={`${payload?.title || 'Flows'}: ${upLabel} above the line, ${downLabel} below, ${n} periods. Totals ${fmt(totUp)} and ${fmt(totDown)}. Use the arrow keys to read each period.`}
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
          <line className="sdc-grid" x1="0" x2="100" y1="50" y2="50" />
          {pts.map((p, i) => {
            const cx = slot * i + slot / 2;
            const u = ((finite(p.up) || 0) / max) * half;
            const dn = ((finite(p.down) || 0) / max) * half;
            const dim = scrub.index !== null && scrub.index !== i ? ' sdc-dim' : '';
            return (
              <g key={`${p.x}-${i}`}>
                {finite(p.up) !== null ? (
                  <rect
                    className={`sdc-up${dim}`}
                    x={cx - w / 2}
                    width={w}
                    y={50 - u - 0.6}
                    height={Math.max(0.3, u)}
                    rx="0.4"
                  />
                ) : null}
                {finite(p.down) !== null ? (
                  <rect
                    className={`sdc-down${dim}`}
                    x={cx - w / 2}
                    width={w}
                    y={50.6}
                    height={Math.max(0.3, dn)}
                    rx="0.4"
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
        <span>{shortDate(pts[0].x, { year: false })}</span>
        <span>{shortDate(pts[n - 1].x)}</span>
      </div>
      <p className="sdc-note">
        Period totals: {upLabel.toLowerCase()} {fmt(totUp)}, {downLabel.toLowerCase()}{' '}
        {fmt(totDown)}.
      </p>
    </div>
  );
}

export default SonarMirroredFlow;
