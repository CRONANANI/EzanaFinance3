'use client';

/**
 * SonarActivityCalendar (Sonar 6.7, Nov 29 2026). Daily event counts on a week-by-day grid
 * with three counted statistics: active days, the longest run of consecutive active days and
 * the busiest day. Adapted from the activity calendar of the Creator dashboard. Fits filing,
 * trading-disclosure, news or lobbying activity where the question is when things happened.
 *
 * A day with no record in the payload is blank (no data); a day reported as zero is a muted
 * cell. The statistics are counts over the payload's own days, never estimates.
 *
 * payload.data = { days: [{ x: 'YYYY-MM-DD', y: count }], eventLabel? }
 */
import { useMemo, useState } from 'react';
import { finite, shortDate } from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

/** Active days, longest consecutive active run and busiest day. */
export function calendarStats(days) {
  const map = new Map(days.map((d) => [String(d.x).slice(0, 10), finite(d.y)]));
  const keys = [...map.keys()].sort();
  let active = 0;
  let best = null;
  let run = 0;
  let longest = 0;
  let prev = null;
  for (const k of keys) {
    const v = map.get(k);
    const on = v !== null && v > 0;
    if (on) {
      active += 1;
      if (!best || v > best.y) best = { x: k, y: v };
      run = prev && Date.parse(k) - Date.parse(prev) === DAY ? run + 1 : 1;
      longest = Math.max(longest, run);
      prev = k;
    } else {
      run = 0;
      prev = null;
    }
  }
  return { active, longest, best, observed: keys.length };
}

export function SonarActivityCalendar({ payload }) {
  const days = useMemo(() => payload?.data?.days || [], [payload]);
  const label = payload?.data?.eventLabel || 'events';
  const [hot, setHot] = useState(null);
  const grid = useMemo(() => {
    const keys = days
      .map((d) => String(d.x).slice(0, 10))
      .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
      .sort();
    if (keys.length < 2) return null;
    const map = new Map(days.map((d) => [String(d.x).slice(0, 10), finite(d.y)]));
    const first = Date.parse(keys[0]);
    const start = first - new Date(first).getUTCDay() * DAY;
    const end = Date.parse(keys.at(-1));
    const cells = [];
    for (let t = start; t <= end; t += DAY) {
      const k = iso(t);
      cells.push({ k, v: map.has(k) ? map.get(k) : undefined });
    }
    const max = Math.max(1, ...cells.map((c) => c.v || 0));
    return { cells, max, weeks: Math.ceil(cells.length / 7) };
  }, [days]);
  const stats = useMemo(() => calendarStats(days), [days]);
  if (!grid) return null;
  const shown = hot ? grid.cells.find((c) => c.k === hot) : null;
  const fill = (v) =>
    `color-mix(in srgb, var(--sdc-primary) ${Math.round(25 + (v / grid.max) * 75)}%, transparent)`;

  return (
    <div className="sdc">
      <dl className="sdc-stats">
        <div>
          <dt>Active days</dt>
          <dd>
            {stats.active} of {stats.observed}
          </dd>
        </div>
        <div>
          <dt>Longest run</dt>
          <dd>{stats.longest} days</dd>
        </div>
        <div>
          <dt>Busiest day</dt>
          <dd>
            {stats.best ? `${shortDate(stats.best.x, { year: false })}: ${stats.best.y}` : 'None'}
          </dd>
        </div>
      </dl>
      <div className="sdc-readout" aria-live="polite">
        {shown ? (
          <span>
            {shortDate(shown.k)} <b>{shown.v === undefined ? 'no data' : `${shown.v} ${label}`}</b>
          </span>
        ) : (
          <span className="sdc-note">Hover or focus a day to read its count.</span>
        )}
      </div>
      <div
        className="sdc-cal"
        style={{
          gridTemplateColumns: `repeat(${grid.weeks}, minmax(0, 1fr))`,
          maxWidth: grid.weeks * 22,
        }}
        role="list"
        aria-label={`${payload?.title || 'Activity'}: ${stats.active} active days, longest run ${stats.longest} days.`}
      >
        {grid.cells.map((c) => (
          <span
            key={c.k}
            role="listitem"
            tabIndex={c.v === undefined ? -1 : 0}
            aria-label={`${shortDate(c.k)}: ${c.v === undefined ? 'no data' : `${c.v} ${label}`}`}
            className={`${c.v === 0 ? 'is-zero' : ''}${hot === c.k ? ' is-hot' : ''}`}
            style={c.v > 0 ? { background: fill(c.v) } : undefined}
            onPointerEnter={() => setHot(c.k)}
            onPointerLeave={() => setHot(null)}
            onFocus={() => setHot(c.k)}
            onBlur={() => setHot(null)}
          />
        ))}
      </div>
    </div>
  );
}

export default SonarActivityCalendar;
