'use client';

import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { ScoreGauge } from '@/components/charts/ScoreGauge';
import { AmSpark } from './AmSpark';
import { AmPct } from './AmPct';

const SYMBOLS = {
  btc: 'BTC',
  eth: 'ETH',
  mcap: 'MCAP',
  fg: 'F&G',
  wti: 'WTI',
  gold: 'GOLD',
  wheat: 'WHEAT',
  crb: 'CRB',
};

function Tile({ metric }) {
  const { id, label, value, delta, positive, sparkline, mood, period, note } = metric;
  return (
    <SummaryMetric
      label={`${label} (${SYMBOLS[id] || id.toUpperCase()})`}
      context={
        mood ? (
          `${mood.label}${note ? `, ${note}` : ''}`
        ) : (
          <>
            <AmPct ch={delta} /> {period}
          </>
        )
      }
      visual={
        mood ? (
          <ScoreGauge score={mood.num} label={`${label}, ${mood.label}`} />
        ) : (
          <AmSpark values={sparkline} positive={positive} w={96} h={28} label={label} />
        )
      }
    >
      {mood ? (
        <>
          {mood.num} <small>/ 100</small>
        </>
      ) : (
        value
      )}
    </SummaryMetric>
  );
}

export function AmMetricsGrid({ stats }) {
  return (
    <SummaryMetrics label="Market overview, sample figures">
      {stats.map((m) => (
        <Tile key={m.id} metric={m} />
      ))}
    </SummaryMetrics>
  );
}
