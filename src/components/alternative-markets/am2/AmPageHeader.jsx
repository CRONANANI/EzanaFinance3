'use client';

import { k } from '@/components/dashboard/kit';

const ASSET_CLASSES = [
  { value: 'crypto', label: 'Crypto', icon: 'bi-currency-bitcoin' },
  { value: 'commodities', label: 'Commodities', icon: 'bi-droplet-half' },
];

/** The page's first line: Crypto and Commodities across the whole canvas, the open one in green. */
export function AmPageHeader({ assetClass, onAssetClassChange }) {
  return (
    <header>
      <h1 className={k.srOnly}>
        Alternative markets: {ASSET_CLASSES.find((c) => c.value === assetClass)?.label}
      </h1>
      <div className="am2-switch" role="group" aria-label="Asset class">
        {ASSET_CLASSES.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={assetClass === c.value}
            onClick={() => onAssetClassChange(c.value)}
          >
            <i className={`bi ${c.icon}`} aria-hidden="true" />
            {c.label}
          </button>
        ))}
      </div>
    </header>
  );
}
