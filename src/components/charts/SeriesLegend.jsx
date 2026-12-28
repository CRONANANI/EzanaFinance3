'use client';

import './series-legend.css';

/**
 * Chart legend that also shows and hides its lines (Dec 27 2026).
 *   items: [{ key, label, color, pct, pctText, on, disabled }]
 */
export function SeriesLegend({ items, onToggle, label = 'Lines on the chart' }) {
  return (
    <div className="ez-legend" role="group" aria-label={label}>
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          className="ez-legend__item"
          aria-pressed={it.on}
          disabled={it.disabled}
          title={it.disabled ? `${it.label}: no data for this range` : undefined}
          onClick={() => onToggle(it.key)}
        >
          <span className="ez-legend__dot" style={{ color: it.color }} aria-hidden="true" />
          <span>{it.label}</span>
          <span className={`ez-legend__pct${it.pct > 0 ? ' is-up' : it.pct < 0 ? ' is-down' : ''}`}>
            {it.pctText}
          </span>
        </button>
      ))}
    </div>
  );
}
