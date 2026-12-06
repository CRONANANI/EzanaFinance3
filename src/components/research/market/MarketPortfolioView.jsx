'use client';

import { Suspense } from 'react';
import { SectorView } from './SectorView';
import { StressTestCard } from './StressTestCard';
import { MPTCard } from './MPTCard';
import { BlackLittermanCard } from './BlackLittermanCard';
import { MonteCarloCard } from './MonteCarloCard';
import { defaultFilters, modelVisible } from '@/lib/research/research-filters';
import './market-portfolio.css';

/**
 * Sector / Portfolio research surfaces, split by `section` ('industry' is the Sector view's
 * id). Sector (Dec 6 2026): the sector heatmap in the Company view's format, then the theme
 * panel (SectorView). Portfolio: stress-test and optimization models. `filters` is the
 * research page's filter state: it narrows the sector tiles and chooses which portfolio
 * models are on the page.
 */
const NO_FILTERS = defaultFilters();

export function MarketPortfolioView({ section = 'industry', filters = NO_FILTERS }) {
  const { direction } = filters.industry;
  const { models } = filters.portfolio;
  return (
    <div className="mpv-root mpv-ledger">
      {section === 'industry' && (
        <Suspense
          fallback={<div className="shm-skeleton-tile" style={{ height: 200 }} aria-hidden />}
        >
          <SectorView direction={direction} />
        </Suspense>
      )}
      {section === 'portfolio' && (
        <div className="mpv-grid">
          {modelVisible(models, 'stress') && <StressTestCard />}
          {modelVisible(models, 'mpt') && <MPTCard />}
          {modelVisible(models, 'black_litterman') && <BlackLittermanCard />}
          {modelVisible(models, 'monte_carlo') && <MonteCarloCard />}
        </div>
      )}
    </div>
  );
}

export default MarketPortfolioView;
