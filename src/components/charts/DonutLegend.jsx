'use client';

import { useState } from 'react';
import { EzDonut } from './EzDonut';
import './donut-legend.css';

const shade = (seg, i) => `ez-dl-${seg.neutral || `s${Math.min(i, 4)}`}`;

/**
 * The house donut with its legend on the right (Dec 27 2026). Hovering a slice or a legend row
 * lights both.
 *   segments: [{ key, label, value, pct, valueText?, neutral?: 'other' | 'cash' }]
 *   centerLabel / centerValue: the middle of the ring at rest
 *   size / stroke: the ring in px (112 and 14 beside a table; larger where it has the room)
 *   segmentValue(segment): the middle while a slice is lit
 */
export function DonutLegend({
  size = 112,
  stroke = 14,
  segments,
  centerLabel,
  centerValue,
  segmentValue,
  ariaLabel,
}) {
  const [active, setActive] = useState(null);
  const arcs = segments.map((x, i) => ({ ...x, className: shade(x, i) }));
  const list = segments.map((x) => `${x.label} ${x.valueText || `${x.pct}%`}`).join(', ');
  return (
    <div className="ez-dl">
      <EzDonut
        className="ez-dl__donut"
        segments={arcs}
        size={size}
        stroke={stroke}
        active={active}
        onActiveChange={setActive}
        ariaLabel={`${ariaLabel}: ${list}`}
        renderCenter={(seg) =>
          seg ? (
            <>
              <span className="ez-dl__label">{seg.label}</span>
              <span className="ez-dl__total">{segmentValue(seg)}</span>
              <span className="ez-dl__pct">{seg.pct}%</span>
            </>
          ) : (
            <>
              <span className="ez-dl__label">{centerLabel}</span>
              <span className="ez-dl__total">{centerValue}</span>
            </>
          )
        }
      />
      <ul className="ez-dl__legend">
        {arcs.map((a) => (
          <li
            key={a.key}
            data-active={active === a.key ? 'true' : undefined}
            onMouseEnter={() => setActive(a.key)}
            onMouseLeave={() => setActive(null)}
          >
            <span className={`ez-dl__swatch ${a.className}`} aria-hidden="true" />
            <span className="ez-dl__name">{a.label}</span>
            <span className="ez-dl__value">{a.valueText || `${a.pct}%`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
