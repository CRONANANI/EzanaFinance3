'use client';

/**
 * Watchlist monitoring cards and the learning link (Dec 27 2026).
 *
 *   WatchlistSignals      best and worst performer today, moves of 5% or more (the big-move
 *                         alert threshold) and the largest sector share, from computeInsights /
 *                         bigMoves over the rows on screen. Tracked names, not holdings.
 *   WatchlistComposition  the tracked stocks by sector, by count, never by money.
 *   RecentAlerts          the latest 'watchlist' notifications (useWatchlistAlerts), read or
 *                         unread as stored. Nothing is invented to fill it.
 *   LearnLink             the watchlist guide in the Help Center.
 */
import Link from 'next/link';
import { Card, InfoTip, Skeleton, cx, k } from '@/components/dashboard/kit';
import { DonutLegend } from '@/components/charts/DonutLegend';
import { displayTicker } from '@/lib/watchlist/asset-classes';
import {
  BIG_MOVE_PCT,
  bigMoves,
  computeInsights,
  fmtTime,
  sectorComposition,
} from '@/lib/watchlist/watchlist-view';
import { Change } from './MonitorParts';

const NOTIFICATIONS_HREF = '/settings?tab=notifications';
const LEARN_HREF = '/help-center/user/article/watchlist-guide';

const tickerOf = (i) => (i.type === 'politician' ? i.name : displayTicker(i.ticker));

/**
 * items  every priced asset on the list, with its quote. Sectors are counted over its stocks only.
 */
export function WatchlistSignals({ items }) {
  const ins = computeInsights(items);
  const stocks = items.filter((i) => i.type === 'stock');
  const { sector } = computeInsights(stocks, 'stocks');
  const moves = bigMoves(items);
  const mover = (label, icon, it) => ({
    icon,
    label,
    value: it ? tickerOf(it) : 'N/A',
    extra: it ? <Change value={it.changePct} /> : null,
  });
  const rows = [
    mover('Best performer', 'bi-arrow-up-right', ins.best),
    mover('Worst performer', 'bi-arrow-down-right', ins.worst),
    {
      icon: 'bi-activity',
      label: `Moves over ${BIG_MOVE_PCT}%`,
      value: moves.length,
      extra: (
        <span className="wlm-muted">
          {moves.length
            ? moves.slice(0, 3).map(tickerOf).join(', ') +
              (moves.length > 3 ? ` +${moves.length - 3}` : '')
            : 'None today'}
        </span>
      ),
    },
    ...(stocks.length
      ? [
          {
            icon: 'bi-pie-chart',
            label: 'Sector concentration',
            value: sector ? `${Math.round(sector.pct)}%` : 'N/A',
            extra: <span className="wlm-muted">{sector ? sector.name : 'Not on record'}</span>,
          },
        ]
      : []),
  ];
  return (
    <Card title="Watchlist signals" tools={<span className={k.note}>Today</span>}>
      {ins.priced === 0 ? (
        <p className={k.note}>No quotes for this list yet, so there is nothing to compare.</p>
      ) : (
        <dl className={cx(k.facts, 'wlm-facts')}>
          {rows.map((r) => (
            <div key={r.label}>
              <dt className={k.factLabel}>
                <i className={`bi ${r.icon}`} aria-hidden="true" />
                {r.label}
              </dt>
              <dd>
                {r.value} {r.extra}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <p className={k.note}>
        Tracked names, not holdings: {ins.priced} of {ins.total} here have a quote.
      </p>
    </Card>
  );
}

export function WatchlistComposition({ items }) {
  const mix = sectorComposition(items);
  if (!mix) return null;
  return (
    <Card
      title="Watchlist composition"
      titleExtra={
        <InfoTip
          label="watchlist composition"
          text="Each stock on this list counts once, whatever its size. This is a count of names by sector, not money invested."
        />
      }
    >
      <DonutLegend
        ariaLabel="Tracked stocks by sector"
        segments={mix.slices.map((x) => ({
          ...x,
          value: x.count,
          valueText: `${x.count} (${x.pct}%)`,
        }))}
        centerLabel="Stocks"
        centerValue={mix.total}
        segmentValue={(seg) => seg.count}
      />
      <p className={k.note}>
        By number of stocks. {mix.classified} of {mix.total} have a sector on record.
      </p>
    </Card>
  );
}

const alertIcon = (a) => {
  const t = `${a.title || ''} ${a.content || ''}`.toLowerCase();
  if (/smart|matched|rule/.test(t)) return 'bi-lightning-charge';
  if (/move|price|%/.test(t)) return 'bi-graph-up-arrow';
  return 'bi-bell';
};

/** alerts  useWatchlistAlerts() result */
export function RecentAlerts({ alerts }) {
  const items = alerts?.items || [];
  return (
    <Card
      title="Recent alerts"
      tools={
        <Link href={NOTIFICATIONS_HREF} className={k.link}>
          View all <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      }
    >
      {alerts?.status === 'loading' ? (
        <Skeleton rows={3} height={32} />
      ) : alerts?.status === 'error' ? (
        <p className={k.note}>
          Alerts could not load.{' '}
          <button type="button" className="wlm-link" onClick={alerts.reload}>
            Retry
          </button>
        </p>
      ) : items.length === 0 ? (
        <p className={k.note}>
          No watchlist alerts yet. Smart rule matches and monitored market movements will appear
          here.
        </p>
      ) : (
        <ul className="wlm-list">
          {items.map((a) => (
            <li key={a.id}>
              <i className={`bi ${alertIcon(a)} wlm-list__icon`} aria-hidden="true" />
              <span className="wlm-list__text">
                <span className="wlm-list__title">{a.title || 'Watchlist alert'}</span>
                <span className="wlm-list__sub">
                  {a.content ? `${a.content} ` : ''}
                  {a.created_at ? fmtTime(a.created_at) : ''}
                </span>
              </span>
              <span className={a.read ? 'wlm-muted' : 'wlm-unread'}>
                {a.read ? 'Read' : 'Unread'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function LearnLink() {
  return (
    <Link href={LEARN_HREF} className="wlm-learn">
      <i className="bi bi-mortarboard" aria-hidden="true" />
      <span>Learn: Managing your watchlist</span>
      <i className="bi bi-arrow-right" aria-hidden="true" />
    </Link>
  );
}
