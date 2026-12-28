'use client';

/**
 * Watchlist building blocks: asset logo, sparkline, the day-change label and the asset-class tabs
 * (text only, emerald when selected, with an icon and the class count). Presentational: the page
 * passes in the active list's items with live quotes.
 */
import { useId, useRef } from 'react';
import { AssetLogo } from '@/components/ds';
import { cx, k } from '@/components/dashboard/kit';
import { CHART } from '@/lib/chart-theme';
import { ASSET_CLASSES, displayTicker } from '@/lib/watchlist/asset-classes';
import { fmtSignedPct, signOf } from '@/lib/watchlist/watchlist-view';

/* ------------------------------------------------------------------ */

/** The issuer's logo for a stock or a fund, a letter for everything else. */
export function AssetAvatar({ item, size = 30 }) {
  const label = item?.type === 'politician' ? item.name : displayTicker(item?.ticker || '');
  const listed = item?.type === 'stock' || item?.type === 'bond_etf';
  return <AssetLogo ticker={label || '?'} src={listed ? undefined : null} size={size} />;
}

/** One month of real daily closes on the shared chart's stroke and gradient. */
export function Sparkline({ points, width = 88, height = 28 }) {
  const id = `wlsp${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (!points || points.length < 2) return <span className={k.muted}>N/A</span>;
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const d = points
    .map(
      (v, i) =>
        `${i ? 'L' : 'M'}${((i / (points.length - 1)) * width).toFixed(1)} ${(
          2 +
          (1 - (v - min) / span) * (height - 4)
        ).toFixed(1)}`,
    )
    .join(' ');
  const up = points[points.length - 1] >= points[0];
  const stroke = up ? 'var(--emerald)' : 'var(--negative)';
  return (
    <svg
      className="wlm-spark"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={up ? 'Up over the month' : 'Down over the month'}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity={CHART.gradientFromOpacity} />
          <stop offset="100%" stopColor={stroke} stopOpacity={CHART.gradientToOpacity} />
        </linearGradient>
      </defs>
      <path d={`${d} L${width} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={CHART.secondaryStrokeWidth}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Change({ value, className = '' }) {
  return (
    <span className={`wlm-num wlm-tone is-${signOf(value)} ${className}`.trim()}>
      {fmtSignedPct(value)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

export function ClassTabs({ value, counts, onChange }) {
  const ref = useRef(null);
  const onKeyDown = (e) => {
    const tabs = [...(ref.current?.querySelectorAll('[role="tab"]') || [])];
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let next = null;
    if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
    if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
    if (next) {
      e.preventDefault();
      next.focus();
      next.click();
    }
  };
  return (
    <div
      ref={ref}
      className={cx(k.seg, k.segWords, k.segLarge, 'wlm-tabs')}
      role="tablist"
      aria-label="Asset class"
      onKeyDown={onKeyDown}
    >
      {ASSET_CLASSES.map((c) => {
        const on = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(c.id)}
          >
            <i className={`bi ${c.icon}`} aria-hidden="true" />
            {c.label}
            <span className="wlm-tabs__count">{counts?.[c.id] || 0}</span>
          </button>
        );
      })}
    </div>
  );
}
