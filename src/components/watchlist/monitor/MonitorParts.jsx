'use client';

/**
 * Watchlist building blocks: asset logo, sparkline, the day-change label and the asset-class tabs
 * (text only, emerald when selected, with an icon and the class count). Presentational: the page
 * passes in the active list's items with live quotes.
 */
import { useRef } from 'react';
import { AssetLogo } from '@/components/ds';
import { cx, k } from '@/components/dashboard/kit';
import { ASSET_CLASSES, displayTicker } from '@/lib/watchlist/asset-classes';
import { fmtSignedPct, signOf } from '@/lib/watchlist/watchlist-view';

/* ------------------------------------------------------------------ */

/** The issuer's logo for a stock or a fund, a letter for everything else. */
export function AssetAvatar({ item, size = 30 }) {
  const label = item?.type === 'politician' ? item.name : displayTicker(item?.ticker || '');
  const listed = item?.type === 'stock' || item?.type === 'bond_etf';
  return <AssetLogo ticker={label || '?'} src={listed ? undefined : null} size={size} />;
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
