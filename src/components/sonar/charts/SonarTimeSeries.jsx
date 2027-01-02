'use client';

/**
 * SonarTimeSeries (Jan 2 2027): the one chart of something over time in a Sonar answer, on the page and in the
 * assistant. Prices, revenue, macro series, ownership and multiples all read the same way:
 *
 *   pointer, touch or arrow keys   the nearest observation, its own date, its value with unit, and the change since
 *                                  the start of what is shown. Nothing between two observations is read out
 *   period                         1Y to All, when the history is long enough
 *   events                         numbered marks on the axis. One opens its context, what the price did before and
 *                                  after, its source and what it does not show. Close marks are gathered into one
 *
 * It draws and does no research: every value, event and change is given to it. Chart rules are the app's own
 * (lib/sonar/chart-system.js): emerald lead, dashed grid, no axis lines, a thin crosshair and a small dot.
 *
 *   lines   [{ id, label, points: [{ x: 'YYYY-MM' | 'YYYY-MM-DD' | year, y }] }]   the first one leads
 *   unit    as the source states it; basis  what one observation is ("Monthly average")
 *   events  [{ id, title, x, when, text, rows: [{ label, text, tone? }], source: { publisher, url }, limit, n? }]
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { VisuallyHidden } from '@/components/ds';
import { valueParts } from '@/lib/sonar/presentation/value-text';
import { formatFigure } from '@/lib/sonar/presentation/contracts';
import { SERIES_COLORS, fillStops, leadColor } from '@/lib/sonar/chart-system';
import {
  axisOf,
  datesOf,
  gathered,
  nearest,
  periodText,
  placed,
  rangesOf,
  stretches,
} from '@/lib/sonar/time-series';
import './sonar-time-series.css';

const ok = (v) => typeof v === 'number' && Number.isFinite(v);
const signed = (v, d = 1) => `${v > 0 ? '+' : ''}${v.toFixed(d)}%`;

/* The number of a tooltip, and its unit once beside it. */
const shown = (v, unit, format) => {
  if (!ok(v)) return { text: 'N/A', per: null };
  if (format) return { text: format(v), per: null };
  return valueParts(v, unit) || { text: formatFigure(v, unit), per: null };
};
/* An axis tick says the size, never the unit: that stands in the chart's heading. */
const tick = (v, unit, step) => {
  const money = /^(?:us\$|\$|usd\b|us dollars?\b|dollars?\b)/i.test(unit || '');
  const a = Math.abs(v);
  const text =
    a >= 1e4
      ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v)
      : v.toLocaleString('en-US', { maximumFractionDigits: step < 0.1 ? 2 : step < 1 ? 1 : 0 });
  return `${money ? '$' : ''}${text}${/^(?:percent|%)/i.test(unit || '') ? '%' : ''}`;
};

/* Marks that follow each other are a run, "3–5". Ones numbered by someone else, as catalysts are by weight, are listed. */
const numbersOf = (events) => {
  const n = events.map((e) => e.n);
  const run = n.length > 1 && n.every((v, i) => !i || v === n[i - 1] + 1);
  return run ? `${n[0]}–${n.at(-1)}` : n.join('·');
};

export function SonarTimeSeries({
  lines = [],
  unit = null,
  basis = null,
  events = [],
  height = 260,
  label,
  judged = false,
  change = 'percent',
  range: firstRange = null,
  zero = false,
  format = null,
  compact = false,
}) {
  const gid = useId().replace(/:/g, '');
  const box = useRef(null);
  const [width, setWidth] = useState(720);
  const [at, setAt] = useState(null);
  const [open, setOpen] = useState(null);
  const all = useMemo(() => lines.map((l) => ({ ...l, points: placed(l.points) })), [lines]);
  const lead = all[0]?.points || [];
  const ranges = useMemo(() => rangesOf(lead), [lead]);
  const [range, setRange] = useState(firstRange);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const o = new ResizeObserver(([e]) => setWidth(Math.max(200, e.contentRect.width)));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const on = ranges.find((r) => r.id === range) || ranges.at(-1) || { id: 'All', from: -Infinity };
  const drawn = all.map((l) => ({ ...l, points: l.points.filter((p) => p.t >= on.from) }));
  const main = drawn[0]?.points.filter((p) => ok(p.y)) || [];
  const axis = axisOf(
    drawn.flatMap((l) => l.points.map((p) => p.y)),
    {
      zero,
      count: height < 200 ? 3 : 4,
    },
  );
  if (main.length < 2 || !axis) return null;
  const t0 = Math.min(...drawn.map((l) => l.points[0]?.t ?? Infinity));
  const t1 = Math.max(...drawn.map((l) => l.points.at(-1)?.t ?? -Infinity));
  const px = (t) => ((t - t0) / (t1 - t0 || 1)) * width;
  const py = (v) => 8 + (1 - (v - axis.lo) / (axis.hi - axis.lo)) * (height - 16);
  const path = (pts) =>
    stretches(pts)
      .map((run) =>
        run.map((p, i) => `${i ? 'L' : 'M'}${px(p.t).toFixed(1)} ${py(p.y).toFixed(1)}`).join(''),
      )
      .join('');
  const start = main[0];
  const end = main.at(-1);
  const tone = judged && end.y < start.y ? 'down' : 'up';
  const stroke = (i) => (i ? SERIES_COLORS[i % SERIES_COLORS.length] : leadColor(tone));
  const point = at == null ? null : nearest(main, at);
  const marks = gathered(
    events
      .map((e) => ({ ...e, t: placed([{ x: e.x, y: 0 }])[0]?.t ?? NaN }))
      .filter((e) => e.t >= t0 && e.t <= t1)
      .sort((a, b) => a.t - b.t)
      .map((e, i) => ({ ...e, n: e.n ?? i + 1 })),
    px,
  );
  const numbered = marks.flatMap((m) => m.events);
  const chosen = numbered.filter((e) => open?.includes(e.id));

  const toTime = (e) => {
    const r = box.current.getBoundingClientRect();
    return t0 + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (t1 - t0);
  };
  const keys = (e) => {
    const i = main.indexOf(point || end);
    const far = e.shiftKey ? 12 : 1;
    const to = { ArrowLeft: i - far, ArrowRight: i + far, Home: 0, End: main.length - 1 }[e.key];
    if (e.key === 'Escape') setAt(null);
    if (to == null) return;
    e.preventDefault();
    setAt(main[Math.max(0, Math.min(main.length - 1, to))].t);
  };
  const since = (p, from) => {
    if (!ok(p?.y) || !ok(from?.y) || p === from) return null;
    if (change === 'points') return `${p.y > from.y ? '+' : ''}${(p.y - from.y).toFixed(2)} pp`;
    return from.y > 0 ? signed((p.y / from.y - 1) * 100) : null;
  };
  const tipAt = point ? px(point.t) : 0;
  const said = point
    ? drawn.map((l, i) => {
        /* A second line is read on the same date, or not at all. */
        const p = i ? l.points.find((x) => x.t === point.t) : point;
        return { ...l, p, v: shown(p?.y, unit, format), i };
      })
    : [];

  return (
    <div className={`sts${compact ? ' is-compact' : ''}`}>
      {ranges.length || lines.length > 1 || basis ? (
        <div className="sts-bar">
          <p className="sts-key">
            {lines.length > 1
              ? lines.map((l, i) => (
                  <span key={l.id}>
                    <i style={{ background: stroke(i) }} aria-hidden="true" />
                    {l.label}
                  </span>
                ))
              : null}
            {basis ? <span className="sts-basis">{basis}</span> : null}
          </p>
          {ranges.length ? (
            <div className="sts-ranges" role="group" aria-label="Period shown">
              {ranges.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  data-native-button
                  aria-pressed={r.id === on.id}
                  onClick={() => {
                    setRange(r.id);
                    setAt(null);
                  }}
                >
                  {r.id}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="sts-frame">
        <div className="sts-y" style={{ height }} aria-hidden="true">
          {axis.ticks.map((v) => (
            <span key={v} style={{ top: py(v) }}>
              {format && !unit ? format(v) : tick(v, unit, axis.step)}
            </span>
          ))}
        </div>
        <div className="sts-main">
          <div
            ref={box}
            className="sts-plot"
            style={{ height }}
            role="slider"
            tabIndex={0}
            aria-label={`${label || lines[0].label}. Use the arrow keys to read each observation`}
            aria-valuemin={0}
            aria-valuemax={main.length - 1}
            aria-valuenow={main.indexOf(point || end)}
            aria-valuetext={`${periodText((point || end).x)}: ${[shown((point || end).y, unit, format).text, shown((point || end).y, unit, format).per].filter(Boolean).join(' ')}`}
            onPointerMove={(e) => setAt(toTime(e))}
            onPointerDown={(e) => setAt(toTime(e))}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
            onBlur={() => setAt(null)}
            onKeyDown={keys}
          >
            <svg width={width} height={height} aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id={`sts${gid}`} x1="0" y1="0" x2="0" y2="1">
                  {fillStops(stroke(0)).map((s) => (
                    <stop
                      key={s.offset}
                      offset={s.offset}
                      stopColor={s.color}
                      stopOpacity={s.opacity}
                    />
                  ))}
                </linearGradient>
              </defs>
              {axis.ticks.map((v) => (
                <line key={v} x1="0" x2={width} y1={py(v)} y2={py(v)} className="sts-grid" />
              ))}
              {lines.length === 1
                ? stretches(drawn[0].points)
                    .filter((run) => run.length > 1)
                    .map((run) => (
                      <path
                        key={run[0].t}
                        d={`${path(run)}L${px(run.at(-1).t).toFixed(1)} ${height}L${px(run[0].t).toFixed(1)} ${height}Z`}
                        fill={`url(#sts${gid})`}
                      />
                    ))
                : null}
              {marks.map((m) => (
                <line
                  key={m.events[0].id}
                  x1={m.x}
                  x2={m.x}
                  y1="0"
                  y2={height}
                  className={`sts-event${m.events.some((e) => open?.includes(e.id)) ? ' is-on' : ''}`}
                />
              ))}
              {drawn.map((l, i) => (
                <path
                  key={l.id}
                  d={path(l.points)}
                  className="sts-line"
                  style={{ stroke: stroke(i) }}
                />
              ))}
              {point ? (
                <>
                  <line x1={tipAt} x2={tipAt} y1="0" y2={height} className="sts-cross" />
                  {said
                    .filter((s) => ok(s.p?.y))
                    .map((s) => (
                      <circle
                        key={s.id}
                        cx={px(s.p.t)}
                        cy={py(s.p.y)}
                        r="3.5"
                        style={{ fill: stroke(s.i) }}
                      />
                    ))}
                </>
              ) : null}
            </svg>
            {point ? (
              <div
                className={`sonar-tip sts-tip${tipAt > width / 2 ? ' is-left' : ''}`}
                style={{ left: tipAt }}
                aria-hidden="true"
              >
                <b>{periodText(point.x)}</b>
                {said.map((s) => (
                  <span key={s.id} className="sts-tip-row">
                    <i style={{ background: stroke(s.i) }} />
                    <span>{s.label}</span>
                    <strong>{s.v.text}</strong>
                  </span>
                ))}
                {said[0].v.per || basis ? (
                  <em>{[basis, said[0].v.per].filter(Boolean).join(', ')}</em>
                ) : null}
                {since(point, start) ? (
                  <em>
                    {since(point, start)} since {periodText(start.x)}
                  </em>
                ) : null}
              </div>
            ) : null}
          </div>
          {marks.length ? (
            <div className="sts-marks">
              {marks.map((m) => {
                const ids = m.events.map((e) => e.id);
                const isOn = ids.some((i) => open?.includes(i));
                const name = m.events
                  .map((e) => `${e.title}, ${e.when || periodText(e.x)}`)
                  .join('; ');
                return (
                  <button
                    key={ids[0]}
                    type="button"
                    data-native-button
                    style={{ left: m.x }}
                    className={isOn ? 'is-on' : undefined}
                    aria-expanded={isOn}
                    aria-controls={`sts-e-${gid}`}
                    aria-label={name}
                    title={name}
                    onClick={() => setOpen(isOn ? null : ids)}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setAt(m.events[0].t)}
                    onPointerLeave={() => setAt(null)}
                  >
                    {numbersOf(m.events)}
                  </button>
                );
              })}
            </div>
          ) : null}
          <div className="sts-x" aria-hidden="true">
            {datesOf(t0, t1, width < 420 ? 3 : 6).map((d) => (
              <span
                key={d.t}
                style={{ left: px(d.t) }}
                className={px(d.t) < 16 ? 'is-first' : px(d.t) > width - 24 ? 'is-last' : undefined}
              >
                {d.text}
              </span>
            ))}
          </div>
        </div>
      </div>
      {numbered.length ? (
        <div id={`sts-e-${gid}`} className="sts-events">
          {chosen.length ? (
            chosen.map((e) => (
              <article key={e.id} className="sts-note">
                <h5>
                  {e.title} <span>{e.when || periodText(e.x)}</span>
                </h5>
                {e.text ? <p>{e.text}</p> : null}
                {e.rows?.length ? (
                  <dl>
                    {e.rows.map((r) => (
                      <div key={r.label}>
                        <dt>{r.label}</dt>
                        <dd className={r.tone ? `is-${r.tone}` : undefined}>{r.text}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {e.limit || e.source ? (
                  <p className="sts-src">
                    {e.limit}{' '}
                    {e.source?.url ? (
                      <a href={e.source.url} target="_blank" rel="noopener noreferrer">
                        {e.source.publisher}
                        <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
                      </a>
                    ) : (
                      e.source?.publisher
                    )}
                  </p>
                ) : null}
              </article>
            ))
          ) : (
            <p className="sts-hint">
              {numbered.length === 1 ? 'The mark is an event.' : 'Each number is an event.'} Choose
              one to read what happened and what the price did.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default SonarTimeSeries;
