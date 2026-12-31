'use client';

/**
 * Dashboard (/home-dashboard), Dec 27 2026 redesign from the founder's approved wireframe.
 *
 * Data: one portfolio snapshot (usePortfolioSnapshot) that every card reads, so no number
 * disagrees with itself, and the performance comparison (usePerformanceComparison, drawn by the
 * Home page's own chart). The member's watchlists come first (Dec 31 2026). Every card holds its size while loading.
 */
import { useState } from 'react';
import { usePortfolioSnapshot } from '@/hooks/usePortfolioSnapshot';
import { usePerformanceComparison } from '@/hooks/usePerformanceComparison';
import {
  useSonarPageContext,
  useSonarPageFacts,
} from '@/components/sonar/companion/SonarCompanionContext';
import { holdingFacts } from '@/lib/sonar/companion/page-findings';
import { BeginnerSpotlight } from '@/components/beginner/BeginnerSpotlight';
import { cx, k } from '@/components/dashboard/kit';
import { DashboardWatchlists } from '@/components/watchlist/board/DashboardWatchlists';
import own from '@/app/(dashboard)/home-dashboard/dashboard.module.css';
import {
  HoldingsCard,
  MetricRow,
  OverviewCard,
  PerformanceCard,
  ProfitsCard,
  SectorCard,
  TransactionsCard,
} from './sections';

const s = { ...k, ...own };

export default function DashboardPage() {
  const [range, setRange] = useState('1M');
  const [custom, setCustom] = useState(null);

  const { data, mode, loading, holdingsLoading, linked, linkedHoldings } = usePortfolioSnapshot();
  const perf = usePerformanceComparison({ mode, range, custom, data, ready: !holdingsLoading });
  const pickRange = (r) => {
    setRange(r);
    setCustom(null);
  };
  const pickCustom = (r) => {
    setCustom(r);
    setRange('CUSTOM');
  };
  /* Which portfolio is on screen, so a question about it is not asked "which one?". */
  useSonarPageContext(
    mode === 'none'
      ? null
      : { pageType: 'portfolio', portfolio: { source: linked ? 'connected' : 'mock' } },
  );
  /* What Sonar's suggested questions may assume: nothing until the holdings have loaded. */
  useSonarPageFacts(
    holdingsLoading || (linked && !linkedHoldings.data)
      ? null
      : holdingFacts(data.holdings, { cash: data.totals.cashBalance }),
  );

  return (
    <div className="ez-canvas">
      <div className={cx(s.page, s.tight)}>
        <h1 className={s.srOnly}>Dashboard</h1>
        <DashboardWatchlists />
        <div className={s.board}>
          <section className={s.intro} aria-label="Portfolio summary">
            <MetricRow data={data} loading={holdingsLoading} />
          </section>
          <div className={s.charts}>
            <OverviewCard
              data={data}
              loading={holdingsLoading}
              change={mode === 'none' ? null : perf.change}
              changeLoading={perf.loading}
              range={range}
              custom={custom}
              mode={mode}
            />
            <PerformanceCard
              perf={perf}
              range={range}
              onRange={pickRange}
              custom={custom}
              onCustom={pickCustom}
              mode={mode}
            />
            <div className={s.pair}>
              <SectorCard data={data} loading={holdingsLoading} />
              <TransactionsCard data={data} loading={loading} mode={mode} />
            </div>
          </div>
          <HoldingsCard
            data={data}
            loading={holdingsLoading}
            error={linked && linkedHoldings.error && !linkedHoldings.data}
            onRetry={linkedHoldings.reload}
            range={range}
            onRange={pickRange}
            mode={mode}
          />
        </div>
        <ProfitsCard data={data} loading={holdingsLoading} />
      </div>

      <BeginnerSpotlight
        pageKey="home-dashboard"
        steps={[
          {
            targetSelector: '[data-tour="watchlist-board"]',
            message: 'Your watchlists, side by side. Pick a name or a row to open it.',
            position: 'bottom',
          },
          {
            targetSelector: '[data-tour="db-snapshot"]',
            message:
              'Your portfolio performance next to the S&P 500, the Nasdaq and gold, for the range you pick.',
            position: 'bottom',
          },
          {
            targetSelector: '[data-tour="db-sectors"]',
            message: 'Sector distribution shows how your money is spread across the market.',
            position: 'top',
          },
        ]}
      />
    </div>
  );
}
