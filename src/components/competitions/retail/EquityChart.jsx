'use client';

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART } from '@/lib/chart-theme';
import { money } from './client';

export function EquityChart({ series }) {
  if (!series?.length || series.length < 2) {
    return (
      <p className="hc-muted">The performance chart starts after the first two daily valuations.</p>
    );
  }
  return (
    <div style={{ width: '100%', height: 180 }}>
      <ResponsiveContainer>
        <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis
            dataKey="date"
            tick={CHART.tick}
            tickMargin={CHART.xTickMargin}
            axisLine={CHART.xAxisLine}
            tickLine={false}
          />
          <YAxis
            tick={CHART.tick}
            tickMargin={CHART.yTickMargin}
            axisLine={false}
            tickLine={false}
            width={70}
            domain={['auto', 'auto']}
          />
          <Tooltip formatter={(v) => money(v)} />
          <Line
            type="monotone"
            dataKey="equity"
            stroke={CHART.primaryStroke}
            strokeWidth={CHART.primaryStrokeWidth}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
