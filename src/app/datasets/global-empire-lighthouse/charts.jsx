'use client';

/** The page's charts: yearly lines and raw-indicator scatters, on tokens. */
import {
  CartesianGrid,
  Label,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART } from '@/lib/chart-theme';
import { f1 } from './parts';

export const LINE_COLORS = [
  'var(--emerald)',
  'var(--gel-b)',
  'var(--echo-chart-blue)',
  'var(--echo-chart-purple)',
  'var(--text-muted)',
];
const TICK = { fontSize: 11, fill: 'var(--text-muted)', fontFamily: 'var(--font-mono)' };

function Tip({ children }) {
  return <div className="gel-ctip">{children}</div>;
}

export function TrendLine({ title, years, series, height = 210, domain = ['auto', 'auto'] }) {
  const data = years.map((y, i) =>
    Object.assign({ y }, ...series.map((s, k) => ({ [`s${k}`]: s.values[i] }))),
  );
  return (
    <figure className="gel-fig" aria-label={title}>
      <figcaption>
        <span>{title}</span>
        {series.length > 1 ? (
          <span className="gel-legend">
            {series.map((s, k) => (
              <span key={s.name}>
                <i
                  className="gel-dot"
                  style={{ background: LINE_COLORS[k % 5] }}
                  aria-hidden="true"
                />
                {s.name}
              </span>
            ))}
          </span>
        ) : null}
      </figcaption>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="var(--gel-grid)" strokeDasharray="3 4" />
            <XAxis
              dataKey="y"
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickMargin={8}
              minTickGap={16}
            />
            <YAxis
              tickMargin={CHART.yTickMargin}
              tick={TICK}
              axisLine={false}
              tickLine={false}
              domain={domain}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ stroke: 'var(--gel-grid)' }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <Tip>
                    <b className="gel-mono">{label}</b>
                    {series.map((s, k) => (
                      <span key={s.name}>
                        {s.name} <b className="gel-mono">{f1(payload[0].payload[`s${k}`])}</b>
                      </span>
                    ))}
                  </Tip>
                ) : null
              }
            />
            {series.map((s, k) => (
              <Line
                key={s.name}
                dataKey={`s${k}`}
                stroke={LINE_COLORS[k % 5]}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3 }}
                isAnimationActive={false}
                connectNulls={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/**
 * rows: [{ iso, name, x, y, xYear, yYear }]. Named dots are the ones in
 * `labelled`; every dot names itself on hover, and the table under the chart
 * carries the same values for keyboard and screen-reader users.
 */
export function RawScatter({
  title,
  rows,
  labelled,
  xLabel,
  yLabel,
  fmtX,
  fmtY,
  log = false,
  xTicks,
  yTicks,
  xDomain,
  yDomain,
  selected,
  onPick,
}) {
  const data = rows.map((r) => ({
    ...r,
    tag: labelled.has(r.iso) || r.iso === selected ? r.name : '',
  }));
  const scale = log ? 'log' : 'linear';
  return (
    <figure className="gel-fig" aria-label={title}>
      <div style={{ height: 320 }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ScatterChart margin={{ top: 12, right: 20, bottom: 22, left: 4 }}>
            <CartesianGrid stroke="var(--gel-grid)" strokeDasharray="3 4" />
            <XAxis
              type="number"
              dataKey="x"
              scale={scale}
              domain={xDomain}
              ticks={xTicks}
              tickFormatter={fmtX}
              tick={TICK}
              axisLine={false}
              tickLine={false}
              tickMargin={6}
            >
              <Label
                value={xLabel}
                position="bottom"
                offset={6}
                style={{ fontSize: 12, fill: 'var(--text-secondary)' }}
              />
            </XAxis>
            <YAxis
              tickMargin={CHART.yTickMargin}
              type="number"
              dataKey="y"
              scale={scale}
              domain={yDomain}
              ticks={yTicks}
              tickFormatter={fmtY}
              tick={TICK}
              axisLine={false}
              tickLine={false}
              width={52}
            />
            <Tooltip
              cursor={false}
              content={({ active, payload }) => {
                const r = active ? payload?.[0]?.payload : null;
                return r ? (
                  <Tip>
                    <b>{r.name}</b>
                    <span>
                      {xLabel} <b className="gel-mono">{fmtX(r.x)}</b> ({r.xYear})
                    </span>
                    <span>
                      {yLabel} <b className="gel-mono">{fmtY(r.y)}</b> ({r.yYear})
                    </span>
                  </Tip>
                ) : null;
              }}
            />
            <Scatter
              data={data}
              isAnimationActive={false}
              onClick={(d) => onPick?.(d?.iso ?? d?.payload?.iso)}
              shape={({ cx, cy, payload }) => (
                <circle
                  cx={cx}
                  cy={cy}
                  r={payload.iso === selected ? 7 : 5}
                  fill={payload.iso === selected ? 'var(--gel-b)' : 'var(--emerald)'}
                  fillOpacity={0.55}
                  stroke={payload.iso === selected ? 'var(--gel-b)' : 'var(--emerald)'}
                  style={{ cursor: 'pointer' }}
                />
              )}
            >
              <LabelList
                dataKey="tag"
                position="top"
                offset={7}
                style={{ fontSize: 11, fill: 'var(--text-secondary)' }}
              />
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <p className="gel-ylab">Vertical axis: {yLabel}</p>
    </figure>
  );
}

export function Spark({ values, label }) {
  const v = values.map((x, i) => [i, x]).filter(([, x]) => x != null);
  if (v.length < 2) return <span className="gel-faint">N/A</span>;
  const lo = Math.min(...v.map((p) => p[1]));
  const hi = Math.max(...v.map((p) => p[1]));
  const n = values.length - 1;
  const pts = v.map(
    ([i, x]) =>
      `${((i / n) * 84 + 2).toFixed(1)},${(22 - ((x - lo) / (hi - lo || 1)) * 18).toFixed(1)}`,
  );
  return (
    <svg className="gel-spark" viewBox="0 0 88 26" role="img" aria-label={label}>
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke="var(--emerald)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle
        cx={pts.at(-1).split(',')[0]}
        cy={pts.at(-1).split(',')[1]}
        r="2"
        fill="var(--emerald)"
      />
    </svg>
  );
}
