'use client';

/**
 * SonarRelativePerformance (Sonar 6.7, Nov 29 2026). A subject against one or more benchmarks,
 * each rebased to 100 at the first date of the selected range, with the benchmark dashed,
 * range pills, a shared crosshair and a lead readout. Adapted from the portfolio versus
 * benchmark card of the Web3 dashboard and the previous-period comparison of the Creator
 * dashboard.
 *
 * Rebasing is a stated transformation of the payload's own closes (value / first value * 100),
 * so the lines compare return paths, never price levels. Only dates every series shares are
 * plotted: the grammar refuses series with no common dates (misaligned_time_axis).
 *
 * payload.data = { series: [{ key, label, role: 'subject' | 'benchmark', points: [{ x, y }] }] }
 */
import { useMemo, useState } from 'react';
import { extent, finite, linePath, shortDate, useScrub, xPct, yPct } from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

const RANGES = [
  { id: '1M', days: 31 },
  { id: '3M', days: 92 },
  { id: '6M', days: 183 },
  { id: 'All', days: null },
];

/** The dates every series reports, in order. */
export function commonDates(series) {
  if (!series.length) return [];
  const sets = series.map(
    (s) => new Set((s.points || []).filter((p) => finite(p?.y) !== null).map((p) => String(p.x))),
  );
  return [...sets[0]].filter((d) => sets.every((st) => st.has(d))).sort();
}

/** Each series rebased to 100 at the first of `dates`. */
export function rebase(series, dates) {
  return series.map((s) => {
    const byX = new Map((s.points || []).map((p) => [String(p.x), finite(p.y)]));
    const first = byX.get(dates[0]);
    return {
      ...s,
      values: dates.map((d) => (first ? (byX.get(d) / first) * 100 : null)),
    };
  });
}

const STROKES = ['var(--sdc-primary)', 'var(--sdc-bench)', 'var(--sdc-compare)'];

export function SonarRelativePerformance({ payload }) {
  const raw = useMemo(() => payload?.data?.series || [], [payload]);
  const series = useMemo(
    () =>
      [...raw]
        .sort((a, b) => (a.role === 'subject' ? -1 : b.role === 'subject' ? 1 : 0))
        .slice(0, 3),
    [raw],
  );
  const all = useMemo(() => commonDates(series), [series]);
  const [range, setRange] = useState('All');
  const dates = useMemo(() => {
    const r = RANGES.find((x) => x.id === range);
    if (!r?.days || !all.length || !/^\d{4}-\d{2}-\d{2}/.test(all.at(-1))) return all;
    const end = Date.parse(all.at(-1));
    const cut = end - r.days * 86400000;
    const kept = all.filter((d) => Date.parse(d) >= cut);
    return kept.length >= 2 ? kept : all;
  }, [all, range]);
  const lines = useMemo(() => rebase(series, dates), [series, dates]);
  const n = dates.length;
  const scrub = useScrub(n);
  const ext = useMemo(
    () =>
      extent(
        lines.flatMap((l) => l.values),
        0.1,
      ),
    [lines],
  );
  if (n < 2 || lines.length < 2) return null;
  const at = scrub.at;
  const subj = lines[0];
  const bench = lines[1];
  const sv = subj.values[at];
  const bv = bench.values[at];
  const spread = finite(sv) !== null && finite(bv) !== null ? sv - bv : null;
  const pct = (v) =>
    finite(v) === null ? 'N/A' : `${v - 100 >= 0 ? '+' : '−'}${Math.abs(v - 100).toFixed(1)}%`;
  const availableRanges = RANGES.filter(
    (r) =>
      !r.days ||
      (all.length && Date.parse(all.at(-1)) - Date.parse(all[0]) > r.days * 86400000 * 0.9),
  );

  return (
    <div className="sdc">
      <div className="sdc-head">
        <div className="sdc-readout" aria-live="polite">
          <span>{shortDate(dates[at])}</span>
          {lines.map((l, i) => (
            <span key={l.key || l.label} className="sdc-key">
              <i
                className={`sdc-swatch${i > 0 ? ' is-dashed' : ''}`}
                style={{ borderTopColor: STROKES[i] }}
                aria-hidden="true"
              />
              {l.label} <b>{pct(l.values[at])}</b>
            </span>
          ))}
          {spread !== null ? (
            <span className={`sdc-chip ${spread > 0 ? 'is-good' : spread < 0 ? 'is-bad' : ''}`}>
              {spread >= 0 ? 'Ahead' : 'Behind'} {Math.abs(spread).toFixed(1)} pts
            </span>
          ) : null}
        </div>
        {availableRanges.length > 1 ? (
          <div className="sdc-pills" role="group" aria-label="Range">
            {availableRanges.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={range === r.id}
                onClick={() => setRange(r.id)}
              >
                {r.id}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div
        className="sdc-plot"
        style={{ height: 220 }}
        tabIndex={0}
        role="img"
        aria-label={`${lines.map((l) => l.label).join(' against ')}, rebased to 100 on ${shortDate(dates[0])}. ${subj.label} ${pct(subj.values[n - 1])}, ${bench.label} ${pct(bench.values[n - 1])} by ${shortDate(dates[n - 1])}. Use the arrow keys to read each date.`}
        onKeyDown={scrub.onKeyDown}
        onPointerMove={scrub.onPointer}
        onPointerDown={scrub.onPointer}
        onPointerLeave={scrub.clear}
      >
        <svg
          className="sdc-svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {ext[0] < 100 && ext[1] > 100 ? (
            <line
              className="sdc-grid"
              x1="0"
              x2="100"
              y1={yPct(100, ext)}
              y2={yPct(100, ext)}
              strokeDasharray="2 3"
            />
          ) : null}
          {lines
            .map((l, i) => (
              <path
                key={l.key || l.label}
                d={linePath(l.values, ext)}
                fill="none"
                stroke={STROKES[i]}
                strokeWidth={i === 0 ? 2 : 1.5}
                strokeDasharray={i === 0 ? undefined : '5 4'}
                strokeLinejoin="round"
              />
            ))
            .reverse()}
        </svg>
        {scrub.index !== null ? (
          <>
            <span className="sdc-cross" style={{ left: `${xPct(at, n)}%` }} />
            {finite(sv) !== null ? (
              <span
                className="sdc-dot"
                style={{ left: `${xPct(at, n)}%`, top: `${yPct(sv, ext)}%` }}
              />
            ) : null}
          </>
        ) : null}
      </div>
      <div className="sdc-axis" aria-hidden="true">
        <span>{shortDate(dates[0], { year: false })}</span>
        <span>{shortDate(dates[Math.floor((n - 1) / 2)], { year: false })}</span>
        <span>{shortDate(dates[n - 1])}</span>
      </div>
      <p className="sdc-note">Each line is rebased to 100 on the first date of the range.</p>
    </div>
  );
}

export default SonarRelativePerformance;
