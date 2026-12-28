'use client';

/**
 * Watchlist overview: tracked assets, market breadth (or disclosed trades on the Politicians
 * tab), new smart matches and unread watchlist alerts, all from pulseSummary() in
 * watchlist-view.js. A card whose data is missing is left out.
 */
import Link from 'next/link';
import { Metric, cx, k } from '@/components/dashboard/kit';
import { fmtTime } from '@/lib/watchlist/watchlist-view';

function Cell({ icon, label, value, unit, children }) {
  return (
    <Metric icon={icon} label={label}>
      <span className={k.metricValue}>
        {value}
        {unit ? <span className={k.metricOf}> {unit}</span> : null}
      </span>
      <span className="wlm-metric-sub">{children}</span>
    </Metric>
  );
}

/**
 * pulse        pulseSummary() output
 * loading      list data still loading (skeleton cells)
 * smartOnly    the table's smart-only filter is on
 * onSmartOnly  toggles it (the New smart matches card)
 */
export function PulseRow({ pulse, loading, smartOnly, onSmartOnly }) {
  if (loading || !pulse) {
    return (
      <div className={cx(k.metrics, k.metricBand)} aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={k.metric}>
            <div className={k.skel} style={{ height: 14, width: '50%' }} />
            <div className={k.skel} style={{ height: 28, width: '35%' }} />
            <div className={k.skel} style={{ height: 14, width: '60%' }} />
          </div>
        ))}
      </div>
    );
  }
  const { tracked, breadth, disclosures, smartMatches, alerts } = pulse;
  return (
    <section className={cx(k.metrics, k.metricBand)} aria-label="Watchlist overview">
      <Cell icon="bi-bookmark" label="Tracked assets" value={tracked.total} unit="in this list">
        {tracked.inClass} in {tracked.classLabel}
      </Cell>
      {breadth ? (
        <Cell
          icon="bi-graph-up"
          label="Market breadth"
          value={`${breadth.up} / ${breadth.priced}`}
          unit="advancing"
        >
          {Math.round(breadth.pct)}% up, {breadth.down} down today
        </Cell>
      ) : disclosures ? (
        <Cell
          icon="bi-bank"
          label={`Disclosed trades (${disclosures.days}d)`}
          value={`${disclosures.count}${disclosures.capped ? '+' : ''}`}
        >
          From the latest filings loaded
        </Cell>
      ) : null}
      <Cell
        icon="bi-lightning-charge"
        label="New smart matches"
        value={smartMatches.count}
        unit={`in ${smartMatches.days} days`}
      >
        <button
          type="button"
          className="wlm-link"
          aria-pressed={smartOnly}
          onClick={() => onSmartOnly(!smartOnly)}
        >
          {smartOnly ? 'Show all rows' : 'Show smart matches'}
        </button>
      </Cell>
      <Cell icon="bi-bell" label="Watchlist alerts" value={alerts.unread} unit="unread">
        <Link href="/settings?tab=notifications" className="wlm-link">
          {alerts.latestAt
            ? `Latest ${fmtTime(alerts.latestAt)}${alerts.scoped ? '' : ', all lists'}`
            : alerts.scoped
              ? 'For this list'
              : 'Across all lists'}
        </Link>
      </Cell>
    </section>
  );
}

export default PulseRow;
