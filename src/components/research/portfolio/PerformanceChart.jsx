'use client';

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART } from '@/lib/chart-theme';
import { day, money, pct } from './format';

/** Cumulative % change of the portfolio and the benchmark from the first shared day. */
export function PerformanceChart({ rows, benchmarkLabel, height = 300 }) {
  /* Over two years, ticks read month and year; shorter windows read month and day. */
  const long =
    rows.length > 1 &&
    Date.parse(rows[rows.length - 1].day) - Date.parse(rows[0].day) > 760 * 86400000;
  const hasBench = rows.some((r) => r.benchmark != null);
  return (
    <div className="pfw-chart" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="pfw-fill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--emerald)"
                stopOpacity={CHART.gradientFromOpacity}
              />
              <stop
                offset="100%"
                stopColor="var(--emerald)"
                stopOpacity={CHART.gradientToOpacity}
              />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray={CHART.gridDash}
            stroke={CHART.gridStroke}
            vertical={false}
          />
          <XAxis
            dataKey="day"
            tick={CHART.tick}
            tickMargin={CHART.xTickMargin}
            axisLine={CHART.xAxisLine}
            tickLine={false}
            minTickGap={48}
            tickFormatter={(d) => day(d, long ? 'month' : 'axis')}
          />
          <YAxis
            tick={CHART.tick}
            tickMargin={CHART.yTickMargin}
            axisLine={false}
            tickLine={false}
            width={52}
            tickFormatter={(v) => pct(v, 0, { sign: true })}
          />
          <Tooltip
            cursor={{ stroke: 'var(--border-primary)' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload;
              return (
                <div className="pfw-tip">
                  <div className="pfw-tip__day">{day(r.day)}</div>
                  <div>
                    Portfolio{' '}
                    <strong className="ds-num">{pct(r.portfolio, 2, { sign: true })}</strong>
                    <span className="pfw-muted"> {money(r.value, { compact: false })}</span>
                  </div>
                  {r.benchmark != null ? (
                    <div>
                      {benchmarkLabel}{' '}
                      <strong className="ds-num">{pct(r.benchmark, 2, { sign: true })}</strong>
                    </div>
                  ) : null}
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="portfolio"
            stroke={CHART.primaryStroke}
            strokeWidth={CHART.primaryStrokeWidth}
            fill="url(#pfw-fill)"
            isAnimationActive={false}
            name="Portfolio"
            connectNulls={false}
          />
          {hasBench ? (
            <Line
              type="monotone"
              dataKey="benchmark"
              stroke={CHART.benchmarkStroke}
              strokeWidth={CHART.secondaryStrokeWidth}
              strokeDasharray={CHART.benchmarkDash}
              dot={false}
              isAnimationActive={false}
              name={benchmarkLabel}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export default PerformanceChart;
