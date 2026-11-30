'use client';

/**
 * ContractYearsChart (Sonar 6.7 release remediation): federal contract obligations by fiscal
 * year, with each year's record state drawn in the chart itself (contractYearStates in
 * lib/sonar/research-board.js), never only in text:
 *
 *   observed       solid bar
 *   observed zero  a marked zero on the baseline, labelled $0 (a real zero)
 *   missing        hatched outline at full height, "no record" (not zero)
 *   incomplete     lighter bar of what is recorded so far, "to date"
 *   unknown        dashed outline, "coverage unknown"
 *
 * The change line compares complete fiscal years only (the planner's generic takeaway could
 * compare an in-progress year with a full one, so it is not used here).
 *
 * Obligations are funding commitments, not revenue.
 */
import { useId } from 'react';
import './contract-years-chart.css';

const STATE_LABEL = {
  observed: 'Recorded obligations',
  observed_zero: 'Recorded as zero',
  missing: 'No record (not zero)',
  incomplete: 'Fiscal year in progress, recorded so far',
  unknown: 'Outside the dataset coverage',
};

const money = (v) => {
  if (v == null) return 'n/a';
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
};

export default function ContractYearsChart({ title, states }) {
  const pid = useId().replace(/:/g, '');
  if (!states?.years?.length) return null;
  const { years } = states;
  const W = 860;
  const H = 270;
  const L = 8;
  const B = 40;
  const T = 34;
  const max = Math.max(1, ...years.map((y) => y.value || 0));
  const slot = (W - L * 2) / years.length;
  const bw = Math.min(46, slot * 0.62);
  const X = (i) => L + slot * i + (slot - bw) / 2;
  const hY = (v) => ((H - B - T) * v) / max;
  const present = [...new Set(years.map((y) => y.state))];
  const missing = years.filter((y) => y.state === 'missing');
  const unknown = years.filter((y) => y.state === 'unknown');
  const fyList = (list) => list.map((y) => `FY${y.fy}`).join(', ');
  /* The comparison is between complete fiscal years only: an in-progress year is never
     compared with a full one, and a missing year is never read as a change to zero. */
  const complete = years.filter((y) => y.state === 'observed' || y.state === 'observed_zero');
  const last = complete[complete.length - 1];
  const prev = complete[complete.length - 2];
  const change =
    last && prev && last.fy === prev.fy + 1 && prev.value > 0
      ? `FY${last.fy} ${money(last.value)}, ${last.value >= prev.value ? 'up' : 'down'} ${Math.abs((last.value / prev.value - 1) * 100).toFixed(1)}% from FY${prev.fy} (latest complete fiscal years).`
      : last
        ? `FY${last.fy} ${money(last.value)}, the latest complete fiscal year.`
        : null;
  return (
    <section className="srb-card srb-chart cyc" data-visual="contract-years">
      <header className="cyc-head">
        <h3 className="cyc-title">{title || 'Federal contract obligations by fiscal year'}</h3>
        <p className="cyc-sub">Obligations, not revenue. Federal fiscal years end September 30.</p>
      </header>
      <svg
        className="cyc-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title || 'Federal contract obligations by fiscal year'}: ${years
          .map((y) => `FY${y.fy} ${y.value != null ? money(y.value) : STATE_LABEL[y.state]}`)
          .join(', ')}.`}
      >
        <defs>
          <pattern
            id={`cyc-hatch-${pid}`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line className="cyc-hatch-line" x1="0" y1="0" x2="0" y2="6" />
          </pattern>
        </defs>
        <line className="cyc-base" x1={L} x2={W - L} y1={H - B} y2={H - B} />
        {years.map((y, i) => {
          const x = X(i);
          const cx = x + bw / 2;
          const full = H - B - T;
          let mark;
          let label = null;
          if (y.state === 'observed' || y.state === 'incomplete') {
            const h = Math.max(1.5, hY(y.value));
            mark = (
              <rect className={`cyc-bar is-${y.state}`} x={x} y={H - B - h} width={bw} height={h} />
            );
            label = money(y.value);
          } else if (y.state === 'observed_zero') {
            mark = <rect className="cyc-zero" x={x} y={H - B - 3} width={bw} height={3} />;
            label = '$0';
          } else if (y.state === 'missing') {
            mark = (
              <rect
                className="cyc-missing"
                x={x}
                y={T}
                width={bw}
                height={full}
                fill={`url(#cyc-hatch-${pid})`}
              />
            );
            label = 'no record';
          } else {
            mark = <rect className="cyc-unknown" x={x} y={T} width={bw} height={full} />;
            label = 'unknown';
          }
          const top =
            y.state === 'observed' || y.state === 'incomplete'
              ? H - B - Math.max(1.5, hY(y.value)) - 6
              : y.state === 'observed_zero'
                ? H - B - 8
                : T - 6;
          return (
            <g key={y.fy}>
              <title>{`FY${y.fy}: ${y.value != null ? money(y.value) : ''} ${STATE_LABEL[y.state]}`}</title>
              {mark}
              <text className={`cyc-val is-${y.state}`} x={cx} y={top} textAnchor="middle">
                {label}
              </text>
              {y.state === 'incomplete' ? (
                <text className="cyc-val is-incomplete" x={cx} y={top - 12} textAnchor="middle">
                  to date
                </text>
              ) : null}
              <text className="cyc-axis" x={cx} y={H - B + 16} textAnchor="middle">
                FY{String(y.fy).slice(2)}
              </text>
            </g>
          );
        })}
      </svg>
      {/* Narrow containers: one row per fiscal year (the vertical bars' labels would be too
          small to read), same states and marks. */}
      <ol className="cyc-rows" aria-label="Federal contract obligations by fiscal year">
        {years.map((y) => (
          <li key={y.fy} className={`cyc-row is-${y.state}`}>
            <span className="cyc-row-fy">FY{y.fy}</span>
            <span className="cyc-row-track">
              <span
                className={`cyc-row-bar is-${y.state}`}
                style={
                  y.state === 'observed' || y.state === 'incomplete'
                    ? { width: `${Math.max(1, (y.value / max) * 100)}%` }
                    : undefined
                }
              />
            </span>
            <span className="cyc-row-v">
              {y.state === 'observed'
                ? money(y.value)
                : y.state === 'incomplete'
                  ? `${money(y.value)} to date`
                  : y.state === 'observed_zero'
                    ? '$0'
                    : y.state === 'missing'
                      ? 'no record'
                      : 'unknown'}
            </span>
          </li>
        ))}
      </ol>
      <ul className="cyc-legend">
        {present.map((s) => (
          <li key={s}>
            <i className={`cyc-key is-${s}`} aria-hidden="true" />
            {STATE_LABEL[s]}
          </li>
        ))}
      </ul>
      {missing.length ? (
        <p className="cyc-note">
          {fyList(missing)}: no record in the dataset, shown as missing, not as zero obligations.
        </p>
      ) : null}
      {unknown.length ? (
        <p className="cyc-note">
          {fyList(unknown)}: outside the dataset&apos;s coverage, so whether obligations were
          recorded is unknown.
        </p>
      ) : null}
      {change ? <p className="cyc-take">{change}</p> : null}
      {states.source ? <p className="cyc-source">Source: {states.source}</p> : null}
    </section>
  );
}
