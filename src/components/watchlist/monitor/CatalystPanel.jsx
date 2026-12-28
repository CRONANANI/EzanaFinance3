'use client';

/**
 * Related catalysts (Market Monitor 2.0, Nov 2026): events for the selected
 * item from sources the app already has (earnings calendar, congressional
 * trades, government contract awards, the economic calendar), through
 * /api/watchlist/catalysts. Real records only: zero items or an error show
 * one line of empty-state copy, never placeholder rows.
 */
import { useAskSonar } from './useAskSonar';
import { Dropdown, MenuItem } from '@/components/ds';
import { Card, Skeleton, k } from '@/components/dashboard/kit';
import { displayTicker } from '@/lib/watchlist/asset-classes';

const KIND_ICON = {
  earnings: 'bi-calendar3',
  congress_trade: 'bi-bank',
  contract_award: 'bi-file-earmark-text',
  economic_release: 'bi-calendar3',
};

const fmtDay = (ymd) => {
  const d = new Date(`${String(ymd).slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime())
    ? ymd
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

/** "NVDA earnings, Nov 19, 2026 (est.)": the line a catalyst adds to the note. */
export const catalystLine = (c) => `${c.title}, ${fmtDay(c.date)}${c.estimated ? ' (est.)' : ''}`;

/**
 * item       the selected row, or null
 * catalysts  useWatchlistCatalysts() result
 * onAddToNote(catalyst) opens the note with the catalyst appended
 */
export function CatalystPanel({ item, catalysts, onAddToNote }) {
  const askSonar = useAskSonar();
  const label = item ? (item.type === 'politician' ? item.name : displayTicker(item.ticker)) : '';
  return (
    <Card title="Related catalysts" tools={item ? <span className="wlm-tag">{label}</span> : null}>
      {!item ? (
        <p className={k.note}>Pick a row to see its upcoming and recent events.</p>
      ) : catalysts.status === 'loading' ? (
        <Skeleton rows={3} height={32} />
      ) : catalysts.status === 'error' || catalysts.items.length === 0 ? (
        <p className={k.note}>No related events on record for {label}.</p>
      ) : (
        <ul className="wlm-list">
          {catalysts.items.map((c) => (
            <li key={`${c.kind}-${c.date}-${c.title}`}>
              <i
                className={`bi ${KIND_ICON[c.kind] || 'bi-calendar3'} wlm-list__icon`}
                aria-hidden="true"
              />
              <span className="wlm-list__text">
                <span className="wlm-list__title">{c.title}</span>
                <span className="wlm-list__sub">
                  {c.detail ? `${c.detail}. ` : ''}
                  <span className="wlm-num">{fmtDay(c.date)}</span>
                  {c.estimated ? ' (est.)' : ''}
                  {c.source ? `, ${c.source}` : ''}
                </span>
              </span>
              <Dropdown
                align="right"
                trigger={
                  <span
                    className="ds-act ds-act--sm ds-act--icon"
                    aria-label={`Actions for ${c.title}`}
                  >
                    <i className="bi bi-three-dots" aria-hidden="true" />
                  </span>
                }
              >
                {c.href ? (
                  <MenuItem
                    icon="bi-box-arrow-up-right"
                    onClick={() => window.location.assign(c.href)}
                  >
                    Open
                  </MenuItem>
                ) : null}
                <MenuItem icon="bi-journal-plus" onClick={() => onAddToNote(c)}>
                  Add to monitoring note
                </MenuItem>
                <MenuItem
                  icon="bi-activity"
                  onClick={() =>
                    askSonar(`What could ${c.title} (${fmtDay(c.date)}) mean for ${label}?`)
                  }
                >
                  Research with Sonar
                </MenuItem>
              </Dropdown>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default CatalystPanel;
