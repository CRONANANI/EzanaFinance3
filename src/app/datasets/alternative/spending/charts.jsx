'use client';

/* ComposedChart, not AreaChart: an AreaChart does not draw a Line child, so the
   year-earlier comparison needs the composed chart (found in production QA). */
/**
 * Consumer Spending charts (Dec 5 2026): the retail sales momentum chart, the
 * selected-category chart and the table sparklines. Every point is a stored Census
 * observation; a missing month is a gap (null), never interpolated.
 */
import { useId } from 'react';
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
import { indexSeries, shiftMonth } from '@/lib/census-retail/metrics';
import { money, moneyExact, month, pct } from './format';

export const RANGES = [
  ['1Y', 12],
  ['3Y', 36],
  ['5Y', 60],
  ['ALL', null],
];

/** Months available for a series (first to last observation). */
export function historyMonths(points) {
  const { periods } = indexSeries(points);
  if (!periods.length) return 0;
  const [y0, m0] = periods[0].split('-').map(Number);
  const [y1, m1] = periods[periods.length - 1].split('-').map(Number);
  return (y1 - y0) * 12 + (m1 - m0) + 1;
}

/** Monthly rows over a range, with the value a year earlier when asked for. */
export function rangeRows(points, range, withPrior = false) {
  const { byPeriod, periods } = indexSeries(points);
  if (!periods.length) return [];
  const last = periods[periods.length - 1];
  const n = RANGES.find(([k]) => k === range)?.[1];
  const first = n ? shiftMonth(last, -(n - 1)) : periods[0];
  const start = first < periods[0] ? periods[0] : first;
  const rows = [];
  for (let p = start; p <= last; p = shiftMonth(p, 1)) {
    const value = byPeriod.has(p) ? byPeriod.get(p) : null;
    const row = { period: p, value };
    if (withPrior) {
      const q = shiftMonth(p, -12);
      row.prior = byPeriod.has(q) ? byPeriod.get(q) : null;
    }
    rows.push(row);
  }
  return rows;
}

const tooltipStyle = {
  background: 'var(--bg-primary)',
  border: '1px solid var(--ez-rule, var(--border-primary))',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-md)',
  fontSize: 12,
};

function LatestDot({ cx, cy, index, count }) {
  if (index !== count - 1 || cx == null || cy == null) return null;
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill="var(--emerald)"
      stroke="var(--bg-primary)"
      strokeWidth={2}
    />
  );
}

export function SalesChart({ rows, showPrior = false, height = 280, advancePeriod }) {
  const gid = `csp-g-${useId().replace(/:/g, '')}`;
  const count = rows.length;
  return (
    <div className="csp-chart" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--emerald)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--emerald)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray={CHART.gridDash}
            stroke={CHART.gridStroke}
            vertical={false}
          />
          <XAxis
            dataKey="period"
            tick={CHART.tick}
            tickMargin={CHART.xTickMargin}
            axisLine={CHART.xAxisLine}
            tickLine={false}
            minTickGap={48}
            tickFormatter={(p) => month(p)}
          />
          <YAxis
            tick={CHART.tick}
            tickMargin={CHART.yTickMargin}
            axisLine={false}
            tickLine={false}
            width={56}
            domain={['auto', 'auto']}
            tickFormatter={money}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            labelFormatter={(p) =>
              `${month(p, 'long')}${p === advancePeriod ? ' (advance estimate)' : ''}`
            }
            formatter={(v, key, item) => {
              if (key === 'prior')
                return [v == null ? 'No observation' : moneyExact(v), '12 months earlier'];
              const prior = item?.payload?.prior;
              const yoy = v != null && prior ? (v / prior - 1) * 100 : null;
              return [
                v == null
                  ? 'No observation'
                  : `${moneyExact(v)}${showPrior && yoy != null ? ` (${pct(yoy)} YoY)` : ''}`,
                'Sales',
              ];
            }}
          />
          {showPrior ? (
            <Line
              type="linear"
              dataKey="prior"
              stroke="var(--text-muted)"
              strokeDasharray="2 4"
              strokeWidth={1.5}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          ) : null}
          <Area
            type="linear"
            dataKey="value"
            stroke="var(--emerald)"
            strokeWidth={2}
            fill={`url(#${gid})`}
            connectNulls={false}
            isAnimationActive={false}
            dot={(props) => <LatestDot key={props.index} {...props} count={count} />}
            activeDot={{ r: 4, fill: 'var(--emerald)', stroke: 'var(--bg-primary)' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** 12-month sparkline from actual observations; a missing month breaks the line. */
export function Sparkline({ points, width = 76, height = 22 }) {
  const vals = points.map((p) => p.value).filter(Number.isFinite);
  if (vals.length < 2) return <span className="csp-na">N/A</span>;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const segs = [];
  let cur = '';
  points.forEach((p, i) => {
    if (!Number.isFinite(p.value)) {
      if (cur) segs.push(cur);
      cur = '';
      return;
    }
    const x = (i * step).toFixed(1);
    const y = (height - 2 - ((p.value - min) / span) * (height - 4)).toFixed(1);
    cur += `${cur ? 'L' : 'M'}${x},${y}`;
  });
  if (cur) segs.push(cur);
  const first = vals[0];
  const last = vals[vals.length - 1];
  const up = last >= first;
  return (
    <svg
      className={`csp-spark ${up ? 'is-up' : 'is-down'}`}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Last 12 months: ended ${up ? 'above' : 'below'} where it started`}
    >
      {segs.map((d) => (
        <path key={d} d={d} fill="none" strokeWidth="1.5" strokeLinejoin="round" />
      ))}
    </svg>
  );
}
