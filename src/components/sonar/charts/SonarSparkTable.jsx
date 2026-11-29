'use client';

/**
 * SonarSparkTable (Sonar 6.7, Nov 29 2026). Several related measures, one row each: label,
 * sparkline, latest value and change over the window, with one shared crosshair. Hovering or
 * arrowing across any sparkline moves every row to the same date, so the reader compares the
 * measures at one moment. Adapted from the 21st.dev Spark Table.
 *
 * Each row keeps its own scale (a sparkline shows shape, not level), so rows in different
 * units can sit together without sharing an axis. The change chip is coloured by the row's
 * goodDirection ('up', 'down' or none for neutral measures such as yields).
 *
 * payload.data = { rows: [{ id, label, sublabel?, unit?, currency?, goodDirection?,
 *                           points: [{ x, y }] }] }
 */
import { useMemo } from 'react';
import { formatFigure } from '@/lib/sonar/presentation/contracts';
import {
  changeOf,
  changeText,
  extent,
  finite,
  linePath,
  shortDate,
  useScrub,
  xPct,
  yPct,
} from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

/** The dates every row reports, in order (the shared crosshair axis). */
export function sharedAxis(rows) {
  if (!rows.length) return [];
  const sets = rows.map((r) => new Set((r.points || []).map((p) => String(p.x))));
  return [...sets[0]].filter((d) => sets.every((s) => s.has(d))).sort();
}

/* A small plain number (an exchange rate, a ratio) keeps four decimals; everything else uses
   the shared formatter. */
function fmtValue(v, unit, currency) {
  const n = finite(v);
  const u = String(unit || '').toLowerCase();
  if (n !== null && !currency && Math.abs(n) < 10 && !['percent', '%', 'usd', 'money'].includes(u))
    return n.toFixed(4);
  return formatFigure(v, unit, { currency: currency || null });
}

export function SonarSparkTable({ payload }) {
  const rows = useMemo(() => (payload?.data?.rows || []).slice(0, 8), [payload]);
  const axis = useMemo(() => sharedAxis(rows), [rows]);
  const n = axis.length;
  const scrub = useScrub(n);
  const prepared = useMemo(
    () =>
      rows.map((r) => {
        const byX = new Map((r.points || []).map((p) => [String(p.x), finite(p.y)]));
        const values = axis.map((d) => byX.get(d) ?? null);
        const vs = values.filter((v) => v !== null);
        return {
          ...r,
          values,
          ext: extent(values, 0.12),
          hi: vs.length ? values.indexOf(Math.max(...vs)) : -1,
          lo: vs.length ? values.indexOf(Math.min(...vs)) : -1,
        };
      }),
    [rows, axis],
  );
  if (n < 2 || !prepared.length) return null;
  const at = scrub.at;
  const unitOf = (r) => r.unit ?? payload?.unit ?? null;

  return (
    <div className="sdc">
      <div className="sdc-readout" aria-live="polite">
        <span>
          {scrub.index === null ? 'Latest' : 'At'} <b>{shortDate(axis[at])}</b>
        </span>
        <span className="sdc-note">Change since {shortDate(axis[0])}</span>
      </div>
      <div
        className="sdc-st"
        role="table"
        aria-label={`${payload?.title || 'Measures'}: ${prepared.length} rows from ${shortDate(axis[0])} to ${shortDate(axis[n - 1])}`}
      >
        <div className="sdc-st-row" role="row">
          <span className="sdc-st-h" role="columnheader">
            Measure
          </span>
          <span className="sdc-st-h" role="columnheader">
            Trend
          </span>
          <span className="sdc-st-h is-num" role="columnheader">
            Value
          </span>
          <span className="sdc-st-h is-num is-chg" role="columnheader">
            Change
          </span>
        </div>
        {prepared.map((r) => {
          const v = r.values[at];
          const c = changeOf(r.values[0], v, unitOf(r));
          const dir = r.goodDirection === 'up' ? 1 : r.goodDirection === 'down' ? -1 : 0;
          const tone =
            !c || !dir || Math.abs(c.value) < 0.05 ? '' : c.value * dir > 0 ? 'is-good' : 'is-bad';
          return (
            <div className="sdc-st-row" role="row" key={r.id || r.label}>
              <span className="sdc-st-lab" role="cell">
                <b title={r.label}>{r.label}</b>
                {r.sublabel ? <span>{r.sublabel}</span> : null}
              </span>
              <span
                className="sdc-st-spark sdc-plot"
                role="cell"
                tabIndex={0}
                aria-label={`${r.label} sparkline. Use the arrow keys to move every row to the same date.`}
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
                  <path
                    d={linePath(r.values, r.ext)}
                    fill="none"
                    stroke="var(--sdc-primary)"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                {[r.hi, r.lo].map((i, k) =>
                  i >= 0 && scrub.index === null ? (
                    <span
                      key={k}
                      className="sdc-dot"
                      style={{
                        left: `${xPct(i, n)}%`,
                        top: `${yPct(r.values[i], r.ext)}%`,
                        width: 5,
                        height: 5,
                        margin: '-2.5px 0 0 -2.5px',
                        background: 'var(--sdc-text-3)',
                      }}
                      aria-hidden="true"
                    />
                  ) : null,
                )}
                {scrub.index !== null ? (
                  <>
                    <span className="sdc-cross" style={{ left: `${xPct(at, n)}%` }} />
                    {finite(v) !== null ? (
                      <span
                        className="sdc-dot"
                        style={{ left: `${xPct(at, n)}%`, top: `${yPct(v, r.ext)}%` }}
                      />
                    ) : null}
                  </>
                ) : null}
              </span>
              <span className="sdc-st-val" role="cell">
                {fmtValue(v, unitOf(r), r.currency)}
              </span>
              <span className="sdc-st-chg" role="cell">
                <span className={`sdc-chip ${tone}`}>{changeText(c)}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default SonarSparkTable;
