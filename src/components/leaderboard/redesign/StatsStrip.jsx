'use client';

import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';

export function StatsStrip({ stats }) {
  if (!stats) return null;

  const formatTime = (iso) => {
    try {
      const d = new Date(iso);
      return d.toISOString().substr(11, 8);
    } catch {
      return '–';
    }
  };

  const cells = [
    {
      label: 'Total traders',
      value: stats.totalTraders?.toLocaleString() ?? '–',
      delta: stats.totalTradersDelta > 0 ? `+${stats.totalTradersDelta}` : null,
    },
    {
      label: 'Average ELO',
      value: stats.avgElo?.toLocaleString() ?? '–',
      delta: stats.avgEloDelta > 0 ? `+${stats.avgEloDelta}` : null,
    },
    {
      label: 'Median ELO',
      value: stats.medianElo?.toLocaleString() ?? '–',
      delta: stats.medianEloDelta > 0 ? `+${stats.medianEloDelta}` : null,
    },
    {
      label: 'Top 1% threshold',
      value: stats.top1PctThreshold?.toLocaleString() ?? '–',
      delta: null,
    },
    {
      label: 'Last update',
      value: formatTime(stats.lastUpdate),
      delta: 'UTC',
      deltaNeutral: true,
    },
  ];

  return (
    <SummaryMetrics label="Leaderboard figures">
      {cells.map((c) => (
        <SummaryMetric key={c.label} label={c.label} context={c.delta}>
          {c.value}
        </SummaryMetric>
      ))}
    </SummaryMetrics>
  );
}
