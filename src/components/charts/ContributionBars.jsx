'use client';

import './contribution-bars.css';

/**
 * Horizontal contribution chart (Dec 27 2026): gains run right from a shared zero line and
 * losses run left. With no losses the zero line sits at the left edge, and the other way round.
 *   rows: [{ key, label, value, valueText, detail }]  detail shows in the tooltip
 */
export function ContributionBars({ rows, label }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  const min = Math.min(0, ...rows.map((r) => r.value));
  const span = max - min || 1;
  const zero = (-min / span) * 100;
  return (
    <ul className="ez-contrib" aria-label={label}>
      {rows.map((r) => {
        const width = Math.max(0.4, (Math.abs(r.value) / span) * 100);
        const down = r.value < 0;
        return (
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the tooltip opens on focus too
          <li key={r.key} className="ez-contrib__row" tabIndex={r.detail ? 0 : undefined}>
            <span className="ez-contrib__label">{r.label}</span>
            <span className="ez-contrib__track" aria-hidden="true">
              <span
                className={`ez-contrib__bar${down ? ' is-down' : ''}`}
                style={{ left: `${down ? zero - width : zero}%`, width: `${width}%` }}
              />
              {min < 0 && max > 0 ? (
                <span className="ez-contrib__zero" style={{ left: `${zero}%` }} />
              ) : null}
            </span>
            <span className={`ez-contrib__value ${down ? 'is-down' : r.value > 0 ? 'is-up' : ''}`}>
              {r.valueText}
            </span>
            {r.detail ? <span className="ez-contrib__tip">{r.detail}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}
