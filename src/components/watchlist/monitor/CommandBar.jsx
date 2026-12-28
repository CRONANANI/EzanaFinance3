'use client';

/**
 * Watchlist page header (Dec 27 2026): label, heading, one line, and the page's two actions. No
 * graphics. Lists are chosen in the ListSelector under it. The page has no import or export, so
 * there is no button for one.
 */
import { ActionButton } from '@/components/ds';
import { k } from '@/components/dashboard/kit';

export function CommandBar({ onAddAsset, onCreateRule, canAdd = true }) {
  return (
    <header className={k.pageHead}>
      <div>
        <p className={k.eyebrow}>Watchlist</p>
        <h1 className={k.h1}>My Watchlists</h1>
        <p className={k.sub}>
          Track investment ideas, monitor market movements and turn opportunities into research.
        </p>
      </div>
      <div className={k.pageActions}>
        <ActionButton icon="bi-layers" onClick={onCreateRule}>
          Create Smart Rule
        </ActionButton>
        <ActionButton
          variant="primary"
          icon="bi-plus-lg"
          data-task-target="watchlist-add-button"
          disabled={!canAdd}
          onClick={onAddAsset}
        >
          Add Asset
        </ActionButton>
      </div>
    </header>
  );
}

export default CommandBar;
