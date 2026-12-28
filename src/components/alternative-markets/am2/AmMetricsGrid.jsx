'use client';

import { Badge, Metric, cx, k } from '@/components/dashboard/kit';
import { ScoreGauge, scoreTone } from '@/components/charts/ScoreGauge';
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
    <Metric
      className="am2-metric"
      mark={<span className="am2-chip">{SYMBOLS[id] || id.toUpperCase()}</span>}
      label={label}
    >
      <div className="am2-metric-body">
        <div className="am2-metric-figures">
          <span className={cx(k.metricValue, 'am2-metric-value')}>
            {mood ? mood.num : value}
            {mood ? <span className={k.metricOf}> / 100</span> : null}
          </span>
          <span className={cx(k.metricSub, 'am2-metric-sub')}>
            {mood ? (
              <>
                <Badge badge={{ label: mood.label, tone: scoreTone(mood.num) }} />
                {note ? <span className="am2-muted">{note}</span> : null}
              </>
            ) : (
              <>
                <AmPct ch={delta} />
                <span className="am2-muted">{period}</span>
              </>
            )}
          </span>
        </div>
        {mood ? (
          <ScoreGauge score={mood.num} label={`${label}, ${mood.label}`} />
        ) : (
          <AmSpark values={sparkline} positive={positive} w={96} h={36} label={label} />
        )}
      </div>
    </Metric>
  );
}

export function AmMetricsGrid({ stats }) {
  return (
    <section className={cx(k.metrics, 'am2-metrics')} aria-label="Market overview, sample figures">
      {stats.map((m) => (
        <Tile key={m.id} metric={m} />
      ))}
    </section>
  );
}
