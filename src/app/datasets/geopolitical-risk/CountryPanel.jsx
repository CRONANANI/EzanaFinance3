'use client';

/* The country panel (side drawer, ?country=ISO3): the latest reading against
   the country's own history, its chart since 1985, and links to the same
   country on the conflict and sanctions pages. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Modal } from '@/components/ds';
import { RANGES, monthLabel, num, signed } from '@/lib/lighthouse/gpr-model';
import { CountryChart } from './charts';

export default function CountryPanel({ country: c, recentMonths, onClose }) {
  const [range, setRange] = useState('10Y');
  const [full, setFull] = useState({ state: 'idle', values: null, months: null });

  /* The page holds ten years; ALL loads the full series once. */
  useEffect(() => {
    if (range !== 'ALL' || full.state === 'ready' || full.state === 'loading') return undefined;
    const ctrl = new AbortController();
    setFull({ state: 'loading', values: null, months: null });
    fetch(`/api/datasets/gpr?country=${c.iso3}`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const body = await r.json();
        setFull({ state: 'ready', values: body.values, months: body.months });
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') setFull({ state: 'error', values: null, months: null });
      });
    return () => ctrl.abort();
  }, [range, c.iso3, full.state]);

  useEffect(() => {
    setRange('10Y');
    setFull({ state: 'idle', values: null, months: null });
  }, [c.iso3]);

  const useFull = range === 'ALL' && full.state === 'ready';
  const chartMonths = useFull ? full.months : recentMonths;
  const chartValues = useFull ? full.values : c.recent;
  const shown = c.change == null ? null : Number(c.change.toFixed(2));
  const dir = shown == null ? null : shown > 0 ? 'up' : shown < 0 ? 'down' : 'flat';

  return (
    <Modal open onClose={onClose} title={c.name} placement="side" size={480} className="gpr-panel">
      <p className="gpr-panel__meta gpr-mono">
        {c.iso3} · {monthLabel(c.month)} · on record since {monthLabel(c.first)}
      </p>
      <dl className="gpr-panel__figs">
        <div>
          <dt>Latest</dt>
          <dd className="gpr-mono">{num(c.latest)}</dd>
        </div>
        <div>
          <dt>Change</dt>
          <dd className={`gpr-mono gpr-delta gpr-delta--${dir || 'flat'}`}>{signed(c.change)}</dd>
        </div>
        <div>
          <dt>Avg since 1985</dt>
          <dd className="gpr-mono">{num(c.longRun)}</dd>
        </div>
        <div>
          <dt>Vs own avg</dt>
          <dd className="gpr-mono">{c.vsOwn == null ? 'N/A' : `${num(c.vsOwn)}×`}</dd>
        </div>
      </dl>
      <p className="gpr-panel__line">
        {c.percentile == null
          ? 'No reading this month.'
          : `The ${monthLabel(c.month)} reading is at or above ${c.percentile}% of ${c.name}'s ${c.observed} monthly readings since ${monthLabel(c.first)}.`}{' '}
        {c.max ? `Highest: ${num(c.max.value)} in ${monthLabel(c.max.month)}.` : ''}
      </p>

      <div className="gpr-panel__chartbar">
        <span className="gpr-chart__title">Country index, monthly</span>
        <div className="gpr-toggles" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              className="gpr-toggle"
              aria-pressed={range === r.key}
              onClick={() => setRange(r.key)}
            >
              {r.key}
            </button>
          ))}
        </div>
      </div>
      {range === 'ALL' && full.state === 'loading' ? (
        <div className="gpr-skel" aria-busy="true" aria-label="Loading the full history" />
      ) : range === 'ALL' && full.state === 'error' ? (
        <p className="gpr-state gpr-state--error" role="alert">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" />
          <span>The full history could not be loaded.</span>
          <button
            type="button"
            className="gpr-textbtn"
            onClick={() => setFull({ state: 'idle', values: null, months: null })}
          >
            Retry
          </button>
        </p>
      ) : (
        <CountryChart months={chartMonths} values={chartValues} range={range} />
      )}
      <p className="gpr-fine">
        Dotted line: the average over the range shown. Share of newspaper articles, in percent, that
        discuss geopolitical tensions and name {c.name}.
        {c.missing ? ` ${c.missing} months have no reading.` : ''}
      </p>

      <h3 className="gpr-h4">Same country elsewhere</h3>
      <ul className="gpr-links">
        <li>
          <Link href={`/datasets/conflict?country=${c.iso3}`}>
            Armed conflict events in {c.name}
          </Link>
        </li>
        <li>
          <Link href="/datasets/sanctions">Sanctions and trade policy</Link>
        </li>
        <li>
          <Link href="/datasets/world-bank">World Bank economic indicators</Link>
        </li>
      </ul>
    </Modal>
  );
}
