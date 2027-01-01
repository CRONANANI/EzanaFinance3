'use client';

/**
 * Watchlist building blocks: asset logo and the day-change label. Presentational: the page
 * passes in the active list's items with live quotes.
 */
import { AssetLogo } from '@/components/ds';
import { displayTicker } from '@/lib/watchlist/asset-classes';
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
