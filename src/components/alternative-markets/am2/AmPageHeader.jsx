'use client';

import { ActionButton } from '@/components/ds';
import { Segmented, k } from '@/components/dashboard/kit';

const VIEWS = {
  crypto: {
    title: 'Crypto & Commodities',
    line: 'Track digital assets, commodities and broader alternative market trends.',
  },
  commodities: {
    title: 'Commodities & Crypto',
    line: 'Track energy, metals and agriculture beside digital assets and broader market trends.',
  },
};

const ASSET_CLASSES = [
  { value: 'crypto', label: 'Crypto', icon: 'bi-currency-bitcoin' },
  { value: 'commodities', label: 'Commodities', icon: 'bi-layers' },
];

/** Label, heading and one line on the left; the page's controls on the right. No graphics. */
export function AmPageHeader({ assetClass, onAssetClassChange, onExport }) {
  const view = VIEWS[assetClass];
  return (
    <header className="am2-page-header">
      <div className="am2-page-header-text">
        <p className={k.eyebrow}>Alternative markets</p>
        <h1 className={k.h1}>{view.title}</h1>
        <p className={k.sub}>{view.line}</p>
      </div>
      <div className="am2-page-header-actions">
        <Segmented
          options={ASSET_CLASSES}
          value={assetClass}
          onChange={onAssetClassChange}
          label="Asset class"
          words
          large
        />
        <ActionButton icon="bi-download" onClick={onExport}>
          Export
        </ActionButton>
        <ActionButton variant="primary" icon="bi-plus-lg" href="/watchlist">
          Watchlist
        </ActionButton>
      </div>
    </header>
  );
}
