'use client';

/**
 * SonarAllocationBar (Sonar 6.7, Nov 29 2026). The parts of one whole as a single segmented
 * bar with a legend of values and shares; hovering or focusing a legend row highlights its
 * segment. Adapted from the allocation bar of the Web3 dashboard and the tick gauge of the
 * Finance dashboard: one horizontal bar reads shares more accurately than a donut.
 *
 * Only for mutually exclusive parts of a stated whole. The registry checks that with
 * isMutuallyExclusive; overlapping categories (a holder in several sectors, an agency in
 * several programmes) are never shown as shares and fall back to ranked values.
 *
 * payload.data = { parts: [{ label, value }], total?, exclusive? }
 */
import { useMemo, useState } from 'react';
import { formatFigure, num, isMutuallyExclusive } from '@/lib/sonar/presentation/contracts';
import './sonar-dashboard-cards.css';

const MAX_SEGMENTS = 6;

/** Parts sorted by value, with everything past the fifth folded into "Other". */
export function allocationSegments(parts) {
  const clean = parts
    .map((p) => ({ label: String(p.label ?? ''), value: num(p.value) }))
    .filter((p) => p.value !== null && p.value > 0)
    .sort((a, b) => b.value - a.value);
  if (clean.length <= MAX_SEGMENTS) return clean;
  const head = clean.slice(0, MAX_SEGMENTS - 1);
  const rest = clean.slice(MAX_SEGMENTS - 1).reduce((s, p) => s + p.value, 0);
  return [...head, { label: 'Other', value: rest, folded: clean.length - (MAX_SEGMENTS - 1) }];
}

export function SonarAllocationBar({ payload }) {
  const d = payload?.data || {};
  const parts = useMemo(() => d.parts || [], [d.parts]);
  const exclusive = isMutuallyExclusive(parts, { exclusive: d.exclusive, total: d.total });
  const segs = useMemo(() => allocationSegments(parts), [parts]);
  const [hot, setHot] = useState(null);
  if (segs.length < 2) return null;
  const whole = num(d.total) ?? segs.reduce((s, p) => s + p.value, 0);
  const fmt = (v) =>
    formatFigure(v, payload?.unit, { currency: payload?.currency || null, compact: true });
  const share = (v) => `${((v / whole) * 100).toFixed(1)}%`;

  if (!exclusive) {
    const max = segs[0].value;
    return (
      <div className="sdc">
        <p className="sdc-note">
          These categories overlap, so they are shown as values, not shares of one total.
        </p>
        <ul className="sdc-legend" style={{ gridTemplateColumns: '1fr' }}>
          {segs.map((p) => (
            <li key={p.label}>
              <span style={{ flex: '0 0 38%' }}>{p.label}</span>
              <span
                style={{
                  flex: 1,
                  height: 8,
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--sdc-tile)',
                }}
              >
                <span
                  className="sdc-s1"
                  style={{
                    display: 'block',
                    height: '100%',
                    width: `${(p.value / max) * 100}%`,
                    borderRadius: 'var(--radius-sm)',
                  }}
                />
              </span>
              <b className="sdc-mono">{fmt(p.value)}</b>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="sdc">
      <div className="sdc-readout">
        <span>
          Total <b>{fmt(whole)}</b>
        </span>
        <span>
          Largest <b>{segs[0].label}</b> {share(segs[0].value)}
        </span>
      </div>
      <div
        className="sdc-alloc"
        role="img"
        aria-label={`${payload?.title || 'Allocation'}: ${segs.map((p) => `${p.label} ${share(p.value)}`).join(', ')}.`}
      >
        {segs.map((p, i) => (
          <span
            key={p.label}
            className={`sdc-s${i + 1}`}
            style={{ flex: `${p.value} 1 0`, opacity: hot === null || hot === i ? 1 : 0.3 }}
          />
        ))}
      </div>
      <ul className="sdc-legend">
        {segs.map((p, i) => (
          <li
            key={p.label}
            tabIndex={0}
            onPointerEnter={() => setHot(i)}
            onPointerLeave={() => setHot(null)}
            onFocus={() => setHot(i)}
            onBlur={() => setHot(null)}
          >
            <span>
              <i className={`sdc-s${i + 1}`} aria-hidden="true" />
              {p.label}
              {p.folded ? ` (${p.folded})` : ''}
            </span>
            <span className="sdc-mono">
              {share(p.value)} <span style={{ color: 'var(--sdc-text-3)' }}>{fmt(p.value)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default SonarAllocationBar;
