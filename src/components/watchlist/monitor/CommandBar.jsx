'use client';

/**
 * Watchlist command bar (Dec 2026, approved Market Monitor wireframe): the
 * MARKET MONITOR label, the one list selector (the active list's name as a
 * Dropdown trigger), the Smart pill when an enabled rule fills the list, and
 * the page actions (Create List, Add Asset as the one primary, Create Smart
 * Rule). Styles: watchlist.css (wlm-cmd).
 */
import { Dropdown, MenuItem } from '@/components/ds';

/**
 * lists        useWatchlists().watchlists
 * activeList   the list on screen
 * smartActive  true when an enabled smart rule fills the active list
 */
export function CommandBar({
  lists,
  activeList,
  smartActive,
  onListChange,
  onCreateList,
  onAddAsset,
  onCreateRule,
}) {
  return (
    <div className="wlm-cmd">
      <div className="wlm-cmd__list">
        <span className="wlm-cmd__eyebrow">Market monitor</span>
        <span className="wlm-cmd__sep" aria-hidden="true" />
        <Dropdown
          trigger={
            <span
              className="wlm-cmd__trigger"
              aria-label={`Active watchlist: ${activeList?.label || 'none'}. Change list`}
            >
              <span className="wlm-cmd__name">{activeList?.label || 'Watchlist'}</span>
              <i className="bi bi-chevron-down" aria-hidden="true" />
            </span>
          }
        >
          {lists.map((l) => (
            <MenuItem
              key={l.id}
              icon={
                l.id === activeList?.id
                  ? 'bi-check-lg'
                  : l.smart
                    ? 'bi-lightning-charge'
                    : undefined
              }
              onClick={() => onListChange(l.id)}
            >
              {l.label} <span className="wlm-num wlm-muted">({l.stocks?.length || 0})</span>
            </MenuItem>
          ))}
        </Dropdown>
        {smartActive ? (
          <span className="wlm-pill wlm-pill--smart">
            <i className="bi bi-lightning-charge-fill" aria-hidden="true" /> Smart
          </span>
        ) : null}
      </div>
      <div className="wlm-cmd__actions">
        <button
          data-native-button
          type="button"
          className="wlm-btn wlm-btn--outline"
          data-task-target="watchlist-create-list"
          onClick={onCreateList}
        >
          <i className="bi bi-plus-lg" aria-hidden="true" /> Create List
        </button>
        <button
          data-native-button
          type="button"
          className="wlm-btn wlm-btn--accent"
          data-task-target="watchlist-add-button"
          onClick={onAddAsset}
        >
          <i className="bi bi-plus-lg" aria-hidden="true" /> Add Asset
        </button>
        <button
          data-native-button
          type="button"
          className="wlm-btn wlm-btn--outline"
          onClick={onCreateRule}
        >
          <i className="bi bi-layers" aria-hidden="true" /> Create Smart Rule
        </button>
      </div>
    </div>
  );
}

export default CommandBar;
