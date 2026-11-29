'use client';

/**
 * SonarEventStream (Sonar 6.7, Nov 29 2026). The most recent records of one kind as a row of
 * numbered tiles, newest first, each with a size bar and its time. Adapted from the block
 * stream of the Web3 dashboard (block number, transaction count, gas used, age). Fits blocks on
 * a chain, contract award actions, 13F or Form 4 filings, or lobbying reports: anything that
 * arrives as a sequence of discrete records with a magnitude.
 *
 * Ages are measured from the payload's asOf, never from the reader's clock, so a stored
 * answer reads the same tomorrow. Size bars share one scale across the visible tiles.
 *
 * payload.data = { items: [{ id, x (datetime), size?, label?, detail? }], sizeLabel?, asOf? }
 */
import { useMemo, useState } from 'react';
import { formatFigure, num } from '@/lib/sonar/presentation/contracts';
import { fmtAmount, shortDate } from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

const MAX_ITEMS = 8;

/** "3d", "5h", "12m" between two instants; null when either is not a date. */
export function ageText(x, asOf) {
  const a = Date.parse(x);
  const b = Date.parse(asOf);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const sec = Math.max(0, Math.round((b - a) / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  if (m < 60 * 48) return `${Math.round(m / 60)}h`;
  return `${Math.round(m / 1440)}d`;
}

export function SonarEventStream({ payload }) {
  const d = payload?.data || {};
  const items = useMemo(
    () =>
      [...(d.items || [])]
        .filter((it) => Number.isFinite(Date.parse(it?.x)))
        .sort((a, b) => Date.parse(b.x) - Date.parse(a.x))
        .slice(0, MAX_ITEMS),
    [d.items],
  );
  const [sel, setSel] = useState(0);
  if (!items.length) return null;
  const max = Math.max(1e-9, ...items.map((it) => num(it.size) || 0));
  const unit = payload?.unit || null;
  const fmt = (v) =>
    fmtAmount(v, unit, formatFigure, { currency: payload?.currency || null, compact: true });
  const cur = items[Math.min(sel, items.length - 1)];

  return (
    <div className="sdc">
      <div
        className="sdc-stream"
        role="listbox"
        aria-label={`${payload?.title || 'Latest records'}, newest first`}
      >
        {items.map((it, i) => (
          <button
            key={it.id || `${it.x}-${i}`}
            type="button"
            role="option"
            aria-selected={i === sel}
            className={`sdc-block${i === sel ? ' is-on' : ''}`}
            onClick={() => setSel(i)}
            onFocus={() => setSel(i)}
          >
            <span className="sdc-block-id sdc-mono">{it.label || it.id}</span>
            <span className="sdc-block-bar" aria-hidden="true">
              <span
                style={{
                  height: `${num(it.size) !== null ? Math.max(6, (num(it.size) / max) * 100) : 0}%`,
                }}
              />
            </span>
            <span className="sdc-block-age sdc-mono">
              {ageText(it.x, d.asOf) || shortDate(it.x, { year: false })}
            </span>
          </button>
        ))}
      </div>
      <div className="sdc-readout" aria-live="polite">
        <span>
          <b>{cur.label || cur.id}</b>
        </span>
        <span>{shortDate(String(cur.x).slice(0, 10))}</span>
        {num(cur.size) !== null ? (
          <span>
            {d.sizeLabel || 'Size'} <b>{fmt(cur.size)}</b>
          </span>
        ) : null}
        {cur.detail ? <span className="sdc-note">{cur.detail}</span> : null}
      </div>
      {d.asOf ? (
        <p className="sdc-note">Ages measured from {shortDate(String(d.asOf).slice(0, 10))}.</p>
      ) : null}
    </div>
  );
}

export default SonarEventStream;
