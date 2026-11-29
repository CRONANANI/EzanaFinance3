'use client';

/**
 * SonarLiveFeed (Sonar 6.7, Nov 29 2026). A reverse-chronological feed of individual records,
 * each with its kind, who or what, the amount and its age, with filter chips by kind. Adapted
 * from the live feed and activity list of the Web3 and Creator dashboards. Fits insider and
 * congressional trades, wallet transfers, award actions, filings and news.
 *
 * "Live" is shown only when the payload says the source is live and the newest record is
 * within its freshness window; otherwise the feed is labelled with its as-of time. Ages are
 * measured from asOf. Amount colour follows direction ('in' or 'out'), never the kind alone,
 * and the direction is also written in text.
 *
 * payload.data = { items: [{ id, x, kind, title, detail?, amount?, direction? }],
 *                  asOf?, live?, freshMinutes? }
 */
import { useMemo, useState } from 'react';
import { formatFigure, num } from '@/lib/sonar/presentation/contracts';
import { fmtAmount, shortDate } from './dashboard-chart-kit';
import { ageText } from './SonarEventStream';
import './sonar-dashboard-cards.css';

const MAX_ITEMS = 12;

export function isLive({ live, asOf, freshMinutes = 15 }, newest) {
  if (!live) return false;
  const a = Date.parse(newest);
  const b = Date.parse(asOf);
  return Number.isFinite(a) && Number.isFinite(b) && b - a <= freshMinutes * 60000;
}

export function SonarLiveFeed({ payload }) {
  const d = payload?.data || {};
  const all = useMemo(
    () =>
      [...(d.items || [])]
        .filter((it) => Number.isFinite(Date.parse(it?.x)) && it?.title)
        .sort((a, b) => Date.parse(b.x) - Date.parse(a.x)),
    [d.items],
  );
  const kinds = useMemo(() => [...new Set(all.map((it) => it.kind).filter(Boolean))], [all]);
  const [kind, setKind] = useState(null);
  if (!all.length) return null;
  const items = all.filter((it) => !kind || it.kind === kind).slice(0, MAX_ITEMS);
  const unit = payload?.unit || null;
  const fmt = (v) =>
    fmtAmount(v, unit, formatFigure, { currency: payload?.currency || null, compact: true });
  const live = isLive(d, all[0].x);

  return (
    <div className="sdc">
      <div className="sdc-head">
        <span className={`sdc-chip${live ? ' is-good' : ''}`}>
          {live ? 'Live' : d.asOf ? `As of ${shortDate(String(d.asOf).slice(0, 10))}` : 'Latest'}
        </span>
        {kinds.length > 1 ? (
          <div className="sdc-pills" role="group" aria-label="Filter by kind">
            <button type="button" aria-pressed={kind === null} onClick={() => setKind(null)}>
              All
            </button>
            {kinds.map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <ol className="sdc-feed" aria-label={`${payload?.title || 'Feed'}, newest first`}>
        {items.map((it, i) => {
          const amt = num(it.amount);
          return (
            <li key={it.id || `${it.x}-${i}`}>
              <span
                className={`sdc-pip ${it.direction === 'in' ? 'sdc-s1' : it.direction === 'out' ? 'sdc-s3' : 'sdc-s6'}`}
                aria-hidden="true"
              />
              <span className="sdc-feed-main">
                <b>{it.title}</b>
                <span>
                  {it.kind ? `${it.kind}` : ''}
                  {it.kind && it.detail ? ' · ' : ''}
                  {it.detail || ''}
                </span>
              </span>
              {amt !== null ? (
                <span
                  className={`sdc-feed-amt sdc-mono${it.direction === 'in' ? ' is-in' : it.direction === 'out' ? ' is-out' : ''}`}
                >
                  {it.direction === 'in' ? '+' : it.direction === 'out' ? '−' : ''}
                  {fmt(Math.abs(amt))}
                  <span className="sdc-sr">
                    {it.direction === 'in' ? ' in' : it.direction === 'out' ? ' out' : ''}
                  </span>
                </span>
              ) : (
                <span />
              )}
              <time className="sdc-feed-age sdc-mono" dateTime={it.x}>
                {ageText(it.x, d.asOf) || shortDate(String(it.x).slice(0, 10), { year: false })}
              </time>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default SonarLiveFeed;
