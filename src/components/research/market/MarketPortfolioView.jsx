'use client';

import { Suspense } from 'react';
import { SectorView } from './SectorView';
import { PortfolioWorkspace } from '@/components/research/portfolio/PortfolioWorkspace';
import { defaultFilters } from '@/lib/research/research-filters';
import './market-portfolio.css';

/**
 * Sector / Portfolio research surfaces, split by `section` ('industry' is the Sector view's
 * id). Sector (Dec 6 2026): the sector heatmap in the Company view's format
 * (SectorView). Portfolio (Dec 6 2026): the portfolio research workspace, which keeps
 * the four models as sections. `filters` is the research page's filter state: it narrows
 * the sector tiles and chooses which portfolio models are on the page.
 */
const NO_FILTERS = defaultFilters();

export function MarketPortfolioView({
  section = 'industry',
  filters = NO_FILTERS,
  onOpenCompany,
  onPortfolioSelection,
  holdingQuery = '',
  onHoldingQuery,
  onHoldings,
}) {
  const { direction } = filters.industry;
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
        <PortfolioWorkspace
          filters={filters}
          onOpenCompany={onOpenCompany}
          onSelection={onPortfolioSelection}
          query={holdingQuery}
          onQuery={onHoldingQuery}
          onHoldings={onHoldings}
        />
      )}
    </div>
  );
}

export default MarketPortfolioView;
