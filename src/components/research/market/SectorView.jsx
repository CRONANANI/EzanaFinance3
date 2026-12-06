'use client';

/**
 * Sector view of US Equities (Dec 6 2026): the Company view's format for sectors. The sector
 * heatmap leads in the same card as the Stock Market Heatmap; the theme research panel
 * (ObsidianPanel) follows it, as the stock tools follow the company map. A tile opens the
 * existing sector panel (SectorDetailModal) at the period being viewed; ?sector= deep links
 * still open it.
 */
import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PinnableCard } from '@/components/ui/PinnableCard';
import { SectorReturnHeatmap } from '@/components/company-research/SectorReturnHeatmap';
import { resolveSectorQuery } from '@/lib/fmp/sector-performance';
import { HEATMAP_DEFAULT_PERIOD } from '@/lib/research/heatmap-universe';
import { ObsidianPanel } from './ObsidianPanel';
import { SectorDetailModal } from './SectorDetailModal';

export function SectorView({ direction = 'all' }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [modal, setModal] = useState(null);

  /* A ?sector= link opens the panel (canonical or display name). */
  const linked = searchParams.get('sector');
  useEffect(() => {
    const raw = linked?.trim();
    if (!raw) {
      setModal(null);
      return;
    }
    const { canonical, display } = resolveSectorQuery(raw);
    if (canonical)
      setModal((m) =>
        m?.sector === canonical
          ? m
          : { sector: canonical, name: display, period: HEATMAP_DEFAULT_PERIOD },
      );
  }, [linked]);

  const writeSector = useCallback(
    (sector) => {
      const params = new URLSearchParams(searchParams.toString());
      if (sector) params.set('sector', sector);
      else params.delete('sector');
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const openSector = (sector, period) => {
    const { display } = resolveSectorQuery(sector);
    setModal({ sector, name: display || sector, period });
    writeSector(sector);
  };

  return (
    <>
      <section className="cr-market-chart-root">
        <div className="cr-heatmap-layout cr-heatmap-layout--full">
          <div className="cr-heatmap-main">
            <PinnableCard cardId="sector-heatmap" section="research">
              <div className="cr-db-card cr-pinnable-inner">
                <div className="heatmap-container">
                  <SectorReturnHeatmap
                    direction={direction}
                    onSelectSector={openSector}
                    header={
                      <header className="rhm-head">
                        <div className="rhm-head-id">
                          <span className="rhm-icon" aria-hidden="true">
                            <i className="bi bi-grid-3x3-gap" />
                          </span>
                          <div className="rhm-head-text">
                            <h2 className="rhm-title">Sector Heatmap</h2>
                            <span className="rhm-desc">
                              The eleven S&amp;P 500 sectors, by Select Sector SPDR ETF ·
                              Performance over the selected period · Tile size by return magnitude
                            </span>
                          </div>
                        </div>
                      </header>
                    }
                  />
                </div>
              </div>
            </PinnableCard>
          </div>
        </div>
      </section>

      <ObsidianPanel />

      <SectorDetailModal
        sector={modal?.sector || null}
        displayName={modal?.name || null}
        range={modal?.period || HEATMAP_DEFAULT_PERIOD}
        isOpen={Boolean(modal)}
        onClose={() => {
          setModal(null);
          writeSector(null);
        }}
      />
    </>
  );
}

export default SectorView;
