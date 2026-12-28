'use client';

import { AmPct } from './AmPct';

/** Slow strip of sample prices. Pauses on hover; stands still, and scrolls, under reduced motion. */
export function MarqueeTicker({ items = [] }) {
  if (items.length === 0) return null;
  const cells = (copy) =>
    items.map((it) => (
      <span
        className="am2-marquee-cell"
        key={`${copy}-${it.symbol}`}
        aria-hidden={copy ? true : undefined}
        data-copy={copy || undefined}
      >
        <span className="am2-marquee-symbol">{it.symbol}</span>
        <span>{it.price}</span>
        <AmPct ch={it.ch} />
      </span>
    ));

  return (
    <div className="am2-marquee" role="region" aria-label="Illustrative prices">
      <div className="am2-marquee-track">
        {cells(0)}
        {cells(1)}
      </div>
    </div>
  );
}
