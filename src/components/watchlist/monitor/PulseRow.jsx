'use client';

/**
 * Watchlist overview: tracked assets, market breadth (or disclosed trades on the Politicians
 * tab), new smart matches and unread watchlist alerts, all from pulseSummary() in
 * watchlist-view.js. A card whose data is missing is left out.
 */
import Link from 'next/link';
import {
  SummaryMetric,
  SummaryMetrics,
  SummaryMetricsSkeleton,
} from '@/components/ds/SummaryMetric';
import { fmtTime } from '@/lib/watchlist/watchlist-view';

function Cell({ label, value, unit, children }) {
  return (
    <SummaryMetric label={label} context={children}>
      {value}
      {unit ? <small>{unit}</small> : null}
    </SummaryMetric>
  );
}

/**
 * pulse        pulseSummary() output
 * loading      list data still loading (skeleton cells)
 * smartOnly    the table's smart-only filter is on
 * onSmartOnly  toggles it (the New smart matches card)
 */
export function PulseRow({ pulse, loading, smartOnly, onSmartOnly }) {
  if (loading || !pulse)
    return <SummaryMetricsSkeleton count={4} label="Loading watchlist figures" />;
  const { tracked, breadth, disclosures, smartMatches, alerts } = pulse;
  return (
    <SummaryMetrics label="Watchlist overview">
      <Cell label="Tracked assets" value={tracked.total} unit="in this list">
        {tracked.inClass} in {tracked.classLabel}
      </Cell>
      {breadth ? (
        <Cell label="Market breadth" value={`${breadth.up} / ${breadth.priced}`} unit="advancing">
          {Math.round(breadth.pct)}% up, {breadth.down} down today
        </Cell>
      ) : disclosures ? (
        <Cell
          label={`Disclosed trades (${disclosures.days}d)`}
          value={`${disclosures.count}${disclosures.capped ? '+' : ''}`}
        >
          From the latest filings loaded
        </Cell>
      ) : null}
      <Cell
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
      <Cell label="Watchlist alerts" value={alerts.unread} unit="unread">
        <Link href="/settings?tab=notifications" className="wlm-link">
          {alerts.latestAt
            ? `Latest ${fmtTime(alerts.latestAt)}${alerts.scoped ? '' : ', all lists'}`
            : alerts.scoped
              ? 'For this list'
              : 'Across all lists'}
        </Link>
      </Cell>
    </SummaryMetrics>
  );
}

export default PulseRow;
