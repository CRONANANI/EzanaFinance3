'use client';

/* Charts for the Geopolitical Risk page: the global index since 1985 with
   its sub-indexes, a country history, and the table sparkline. Recharts with
   the platform theme (CHART); flat, faint dashed grid, 11px ticks, emerald
   main series, comparisons neutral and dotted. */
import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART } from '@/lib/chart-theme';
import { RANGES, monthLabel, num } from '@/lib/lighthouse/gpr-model';
import { eventForMonth } from '@/lib/lighthouse/gpr-events';

function RangeToggle({ value, onChange, options = RANGES, label }) {
  return (
    <div className="gpr-toggles" role="group" aria-label={label}>
      {options.map((r) => (
        <button
          key={r.key}
          type="button"
          className="gpr-toggle"
          aria-pressed={value === r.key}
          onClick={() => onChange(r.key)}
        >
          {r.key}
        </button>
      ))}
    </div>
  );
}

const yearTick = (ym) => String(ym).slice(0, 4);
const monthTick = (ym) => monthLabel(ym).replace(/ (\d{2})(\d{2})$/, " '$2");

function ChartTooltip({ active, payload, label, unit }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="gpr-tip">
      <div className="gpr-tip__month">{monthLabel(label, true)}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="gpr-tip__row">
          <span className="gpr-tip__key" style={{ '--c': p.color }}>
            {p.name}
          </span>
          <span className="gpr-mono">{num(p.value, unit === 'pct' ? 2 : 1)}</span>
        </div>
      ))}
    </div>
  );
}

/* Phones get fewer spike labels so they do not collide. */
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

/* A labelled peak with a known event (Dec 16 2026): a pulsing emerald dot
   that opens the event panel. The hit target is a 28px circle; the pulse is
   CSS (gpr-evdot), still under prefers-reduced-motion. */
function EventDot({ cx, cy, ev, value, active, onOpen }) {
  if (cx == null || cy == null) return null;
  const open = () => onOpen?.(ev.month);
  return (
    <g
      className={`gpr-evdot${active ? ' is-active' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={`${ev.title}, ${monthLabel(ev.month, true)}, index ${num(value, 1)}. Open details.`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
    >
      <circle className="gpr-evdot__pulse" cx={cx} cy={cy} r={5} />
      <circle className="gpr-evdot__ring" cx={cx} cy={cy} r={9} />
      <circle className="gpr-evdot__core" cx={cx} cy={cy} r={4.5} />
      <circle className="gpr-evdot__hit" cx={cx} cy={cy} r={14} />
    </g>
  );
}

/** The global index since 1985, threats and acts optional, spikes labelled;
    peaks with a known event pulse and open its panel (onEvent). */
export function GlobalChart({ months, global, onEvent, activeEvent = null }) {
  const [range, setRange] = useState('ALL');
  const [show, setShow] = useState({ threats: false, acts: false });
  const n = RANGES.find((r) => r.key === range)?.months ?? Infinity;
  const from = Number.isFinite(n) ? Math.max(0, months.length - n) : 0;
  const data = useMemo(
    () =>
      months.slice(from).map((m, i) => ({
        m,
        gpr: global.series.gpr[from + i],
        threats: global.series.threats?.[from + i] ?? null,
        acts: global.series.acts?.[from + i] ?? null,
      })),
    [months, global, from],
  );
  const narrow = useNarrow();
  const inRange = global.peaks.filter((p) => p.month >= months[from]);
  const peaks = narrow ? inRange.slice(0, 3) : inRange;
  const hasSub = Boolean(global.series.threats && global.series.acts);
  const long = data.length > 60;

  return (
    <figure className="gpr-chart">
      <div className="gpr-chart__bar">
        <figcaption className="gpr-chart__title">
          Global index, monthly, {monthLabel(months[from])} to{' '}
          {monthLabel(months[months.length - 1])}
        </figcaption>
        <div className="gpr-chart__controls">
          {hasSub && (
            <div className="gpr-toggles" role="group" aria-label="Sub-indexes">
              <button
                type="button"
                className="gpr-toggle gpr-toggle--series"
                aria-pressed={show.threats}
                onClick={() => setShow((s) => ({ ...s, threats: !s.threats }))}
              >
                <i className="gpr-swatch gpr-swatch--threats" aria-hidden="true" />
                Threats
              </button>
              <button
                type="button"
                className="gpr-toggle gpr-toggle--series"
                aria-pressed={show.acts}
                onClick={() => setShow((s) => ({ ...s, acts: !s.acts }))}
              >
                <i className="gpr-swatch gpr-swatch--acts" aria-hidden="true" />
                Acts
              </button>
            </div>
          )}
          <RangeToggle value={range} onChange={setRange} label="Time range" />
        </div>
      </div>
      <div className="gpr-chart__plot">
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data} margin={{ top: 22, right: narrow ? 28 : 12, bottom: 0, left: 0 }}>
            <CartesianGrid
              strokeDasharray={CHART.gridDash}
              stroke={CHART.gridStroke}
              vertical={false}
            />
            <XAxis
              dataKey="m"
              tick={CHART.tick}
              tickMargin={CHART.xTickMargin}
              axisLine={CHART.xAxisLine}
              tickLine={false}
              tickFormatter={long ? yearTick : monthTick}
              minTickGap={long ? 36 : 24}
            />
            <YAxis
              tick={CHART.tick}
              tickMargin={CHART.yTickMargin}
              axisLine={false}
              tickLine={false}
              width={40}
            />
            <Tooltip content={<ChartTooltip />} />
            {global.baseline != null && (
              <ReferenceLine
                y={global.baseline}
                stroke={CHART.benchmarkStroke}
                strokeDasharray={CHART.benchmarkDash}
              />
            )}
            {show.threats && (
              <Line
                name="Threats"
                type="monotone"
                dataKey="threats"
                stroke="var(--warning)"
                strokeWidth={CHART.secondaryStrokeWidth}
                dot={false}
                isAnimationActive={false}
              />
            )}
            {show.acts && (
              <Line
                name="Acts"
                type="monotone"
                dataKey="acts"
                stroke="var(--purple)"
                strokeWidth={CHART.secondaryStrokeWidth}
                strokeDasharray="4 3"
                dot={false}
                isAnimationActive={false}
              />
            )}
            <Line
              name="Global index"
              type="monotone"
              dataKey="gpr"
              stroke={CHART.primaryStroke}
              strokeWidth={CHART.primaryStrokeWidth}
              dot={false}
              isAnimationActive={false}
            />
            {peaks.map((p) => {
              const ev = eventForMonth(p.month);
              return (
                <ReferenceDot
                  key={p.month}
                  x={p.month}
                  y={p.value}
                  r={3}
                  fill="var(--emerald)"
                  stroke="var(--bg-primary)"
                  shape={
                    ev
                      ? (props) => (
                          <EventDot
                            {...props}
                            ev={ev}
                            value={p.value}
                            active={activeEvent === p.month}
                            onOpen={onEvent}
                          />
                        )
                      : undefined
                  }
                  label={{
                    value: monthLabel(p.month),
                    position: 'top',
                    offset: ev ? 14 : 5,
                    fill: 'var(--text-muted)',
                    fontSize: 11,
                  }}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {peaks.length > 0 && (
        <p className="gpr-fine">
          Dotted line: the 1985 to 2019 average ({num(global.baseline, 1)}). Labelled: the highest
          monthly readings in this range, at least 18 months apart (
          {peaks.map((p) => `${monthLabel(p.month)} ${num(p.value, 1)}`).join(', ')}). Select a
          pulsing dot for the event behind it.
        </p>
      )}
    </figure>
  );
}

/** One country's history; ranges up to ten years from the page data, ALL
    from the full series once loaded. */
export function CountryChart({ months, values, range }) {
  const n = RANGES.find((r) => r.key === range)?.months ?? Infinity;
  const from = Number.isFinite(n) ? Math.max(0, months.length - n) : 0;
  const data = months.slice(from).map((m, i) => ({ m, v: values[from + i] }));
  const long = data.length > 60;
  const avg = useMemo(() => {
    const v = values.filter((x) => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }, [values]);
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid
          strokeDasharray={CHART.gridDash}
          stroke={CHART.gridStroke}
          vertical={false}
        />
        <XAxis
          dataKey="m"
          tick={CHART.tick}
          tickMargin={CHART.xTickMargin}
          axisLine={CHART.xAxisLine}
          tickLine={false}
          tickFormatter={long ? yearTick : monthTick}
          minTickGap={28}
        />
        <YAxis
          tick={CHART.tick}
          tickMargin={CHART.yTickMargin}
          axisLine={false}
          tickLine={false}
          width={40}
        />
        <Tooltip content={<ChartTooltip unit="pct" />} />
        {avg != null && (
          <ReferenceLine
            y={avg}
            stroke={CHART.benchmarkStroke}
            strokeDasharray={CHART.benchmarkDash}
          />
        )}
        <Line
          name="Country index"
          type="monotone"
          dataKey="v"
          stroke={CHART.primaryStroke}
          strokeWidth={CHART.primaryStrokeWidth}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** A small server-free SVG sparkline; null gaps break the line. */
export function Sparkline({ values, label, width = 120, height = 24 }) {
  const v = values || [];
  const present = v.filter((x) => x != null);
  if (present.length < 2) return <span className="gpr-na">N/A</span>;
  const max = Math.max(...present);
  const min = Math.min(...present);
  const span = max - min || 1;
  const x = (i) => (i / (v.length - 1)) * (width - 2) + 1;
  const y = (val) => height - 2 - ((val - min) / span) * (height - 4);
  let d = '';
  let pen = false;
  v.forEach((val, i) => {
    if (val == null) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(val).toFixed(1)}`;
    pen = true;
  });
  const li = v.length - 1 - [...v].reverse().findIndex((val) => val != null);
  return (
    <svg
      className="gpr-spark"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
    >
      <path d={d} />
      <circle cx={x(li)} cy={y(v[li])} r="2" />
    </svg>
  );
}
