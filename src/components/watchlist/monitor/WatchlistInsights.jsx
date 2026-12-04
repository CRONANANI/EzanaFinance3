'use client';

/**
 * Lower Market Monitor panels and the learning link (Dec 2026, approved
 * Market Monitor wireframe).
 *
 *   WatchlistSignals  best and worst performer today, moves of 5% or more
 *                     (the big-move alert threshold) and the largest sector
 *                     share, all from computeInsights / bigMoves over the rows
 *                     on screen. Tracked names, not holdings.
 *   RecentAlerts      the latest 'watchlist' notifications (useWatchlistAlerts),
 *                     read or unread as stored. Nothing is invented to fill it.
 *   LearnLink         the watchlist guide in the Help Center.
 */
import Link from 'next/link';
import { displayTicker } from '@/lib/watchlist/asset-classes';
import {
  BIG_MOVE_PCT,
  bigMoves,
  computeInsights,
  fmtSignedPct,
  fmtTime,
} from '@/lib/watchlist/watchlist-view';

const NOTIFICATIONS_HREF = '/settings?tab=notifications';
const LEARN_HREF = '/help-center/user/article/watchlist-guide';

const tickerOf = (i) => (i.type === 'politician' ? i.name : displayTicker(i.ticker));

function Stat({ label, value, sub, tone }) {
  return (
    <div className="wlm-stat">
      <span className="wlm-stat__label">{label}</span>
      <span className="wlm-num wlm-stat__value">{value}</span>
      {sub ? (
        <span className={`wlm-stat__sub${tone ? ` wlm-num wlm-tone is-${tone}` : ''}`}>{sub}</span>
      ) : null}
    </div>
  );
}

/**
 * items    the visible rows (itemsForClass with quotes)
 * classId  the active asset class
 */
export function WatchlistSignals({ items, classId }) {
  const ins = computeInsights(items, classId);
  const moves = bigMoves(items);
  const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
  return (
    <section className="wlm-card wlm-signals" aria-labelledby="wlm-sig-h">
      <header className="wlm-card__head">
        <i className="bi bi-bar-chart-line wlm-card__icon" aria-hidden="true" />
        <h2 id="wlm-sig-h" className="wlm-card__title">
          Watchlist signals
        </h2>
        <span className="wlm-card__note">Tracked names, not holdings</span>
      </header>
      {ins.priced === 0 ? (
        <p className="wlm-empty">No quotes for this class yet, so there is nothing to compare.</p>
      ) : (
        <div className="wlm-signals__grid">
          <Stat
            label="Best Performer"
            value={ins.best ? tickerOf(ins.best) : 'N/A'}
            sub={ins.best ? fmtSignedPct(ins.best.changePct) : null}
            tone={ins.best ? tone(ins.best.changePct) : null}
          />
          <Stat
            label="Worst Performer"
            value={ins.worst ? tickerOf(ins.worst) : 'N/A'}
            sub={ins.worst ? fmtSignedPct(ins.worst.changePct) : null}
            tone={ins.worst ? tone(ins.worst.changePct) : null}
          />
          <Stat
            label={`Moves Over ${BIG_MOVE_PCT}%`}
            value={moves.length}
            sub={
              moves.length
                ? moves.slice(0, 3).map(tickerOf).join(', ') +
                  (moves.length > 3 ? ` +${moves.length - 3}` : '')
                : 'None today'
            }
          />
          <Stat
            label="Sector Concentration"
            value={ins.sector ? `${Math.round(ins.sector.pct)}%` : 'N/A'}
            sub={ins.sector ? ins.sector.name : 'Sector not on record'}
          />
        </div>
      )}
    </section>
  );
}

const alertIcon = (a) => {
  const t = `${a.title || ''} ${a.content || ''}`.toLowerCase();
  if (/smart|matched|rule/.test(t)) return 'bi-layers';
  if (/move|price|%/.test(t)) return 'bi-graph-up-arrow';
  return 'bi-bell';
};

/** alerts  useWatchlistAlerts() result */
export function RecentAlerts({ alerts }) {
  const items = alerts?.items || [];
  return (
    <section className="wlm-card wlm-alerts" aria-labelledby="wlm-al-h">
      <header className="wlm-card__head">
        <i className="bi bi-bell wlm-card__icon" aria-hidden="true" />
        <h2 id="wlm-al-h" className="wlm-card__title">
          Recent alerts
        </h2>
        <Link href={NOTIFICATIONS_HREF} className="wlm-link wlm-link--strong">
          View All <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      </header>
      {alerts?.status === 'loading' ? (
        <div className="wlm-skel-stack" aria-hidden="true">
          <span className="wlm-skel wlm-skel--row" />
          <span className="wlm-skel wlm-skel--row" />
        </div>
      ) : alerts?.status === 'error' ? (
        <p className="wlm-empty">
          Alerts could not load.{' '}
          <button type="button" className="wlm-link" onClick={alerts.reload}>
            Retry
          </button>
        </p>
      ) : items.length === 0 ? (
        <p className="wlm-empty">
          No watchlist alerts yet. Smart rule matches and big moves land here.
        </p>
      ) : (
        <ul className="wlm-alerts__list">
          {items.map((a) => (
            <li key={a.id} className="wlm-alerts__row">
              <i className={`bi ${alertIcon(a)} wlm-alerts__icon`} aria-hidden="true" />
              <span className="wlm-alerts__text">
                <span className="wlm-alerts__title wlm-ellipsis" title={a.title || ''}>
                  {a.title || 'Watchlist alert'}
                </span>
                <span className="wlm-alerts__sub">
                  {a.content ? `${a.content} ` : ''}
                  {a.created_at ? fmtTime(a.created_at) : ''}
                </span>
              </span>
              <span className={`wlm-alerts__state${a.read ? ' is-read' : ''}`}>
                {a.read ? 'Read' : 'Unread'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LearnLink() {
  return (
    <Link href={LEARN_HREF} className="wlm-learn">
      <i className="bi bi-mortarboard wlm-learn__icon" aria-hidden="true" />
      <span className="wlm-learn__text">Learn: Managing your watchlist</span>
      <i className="bi bi-arrow-right wlm-learn__go" aria-hidden="true" />
    </Link>
  );
}
