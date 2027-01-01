'use client';

import dynamic from 'next/dynamic';
import { Card, InfoTip, cx, k } from '@/components/dashboard/kit';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { fmtSignedPct } from '@/lib/dashboard/derive';
import { AmPct } from './AmPct';

/* The Home page's chart, on its own chunk so the chart library stays out of first load. */
const PortfolioComparisonChart = dynamic(
  () =>
    import('@/components/home/PortfolioComparisonChart').then((m) => m.PortfolioComparisonChart),
  {
    ssr: false,
    loading: () => <div className={cx(k.skel, 'am2-chart-hold')} aria-hidden="true" />,
  },
);

const ENDS = { start: '24h earlier', end: 'Sample price' };

/*
 * Market performance: the selected asset's sample price and 24 hour change, with an illustrative
 * line between the two on the shared chart. The page has no price history, so there are no
 * periods to choose, no dates, no tooltip values and no high or low, and assets are not compared
 * on one chart. The picker lists the prices table's rows; clicking a row there selects it too.
 * `actions` holds the council's Start a pitch and Send to team (members only).
 */
export function AmPriceChart({
  assetName,
  assetTicker,
  currentPrice,
  delta,
  deltaAbs,
  rows,
  assets = [],
  onAssetSelect,
  star = null,
  actions = null,
}) {
  return (
    <Card
      title="Market performance"
      className={cx(k.chartHost, 'am2-chart')}
      titleExtra={
        <InfoTip
          label="market performance"
          text="The two ends of the line are the sample price now and 24 hours earlier. The path between them is illustrative. It is not price history."
        />
      }
      tools={
        <>
          {actions}
          <EzDropdown
            label="Asset shown in the chart"
            size="sm"
            align="end"
            options={assets.map((a) => ({ value: a.ticker, label: `${a.name} (${a.ticker})` }))}
            value={assetTicker}
            onChange={onAssetSelect}
          />
          {star}
        </>
      }
    >
      <div className="am2-chart-head">
        <span className="am2-chart-price">{currentPrice}</span>
        <span className="am2-chart-delta">
          <AmPct ch={delta} />
          <span className="am2-muted">{deltaAbs} in 24h</span>
        </span>
      </div>
      <PortfolioComparisonChart
        data={rows}
        series={[{ key: 'asset', label: assetName, color: 'var(--emerald)', lead: true }]}
        timeframe="24h"
        formatTick={(at) => ENDS[at] || ''}
        interactive={false}
        summary={`${assetName}: ${fmtSignedPct(delta)} over 24 hours in the sample data. The line is illustrative.`}
        height={290}
      />
      <p className={k.note}>Illustrative line, not price history.</p>
    </Card>
  );
}
