'use client';

/**
 * Watchlist securities (Market Monitor 2.0, Nov 2026): one table for the
 * active list's items in the active class.
 *
 * Rows come from the pure helpers in watchlist-view.js:
 *   paginate(sortItems(filterItems(items, { q, starredOnly, smartOnly }), key, dir), page)
 * The Added Reason column is addedLabel(item): "Manual", or the stored smart
 * reason, never one composed here. Sparklines come from useSparklines.
 *
 * Dec 2026 (approved Market Monitor wireframe): every class renders as one
 * compact institutional table (Ticker, Name, Price, Day Change, 1M Trend,
 * Starred, Added Reason, Actions; politicians swap the price columns for
 * party, chamber and latest disclosure). The per-row Buy button left the row
 * face: the same mock-trading link lives in the row menu ("Buy in mock
 * trading"). The table opens on the first rows with "Show all", then pages.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Dropdown, EmptyState, MenuItem } from '@/components/ds';
import { ActionMenuButton, ContextMenu } from '@/components/ui/context-menu';
import { watchlistItemActions } from '@/lib/ui/resource-actions';
import { displayTicker } from '@/lib/watchlist/asset-classes';
import {
  addedLabel,
  filterItems,
  fmtUSD,
  paginate,
  sonarPrompt,
  sortItems,
} from '@/lib/watchlist/watchlist-view';
import { useAskSonar } from './useAskSonar';
import { Change, Sparkline } from './MonitorParts';

/** Rows shown before "Show all" (the wireframe's compact view). */
const COLLAPSED_ROWS = 6;

const PRICED_COLS = [
  { key: 'ticker', label: 'Ticker', left: true },
  { key: 'name', label: 'Name', left: true },
  { key: 'price', label: 'Price' },
  { key: 'changePct', label: 'Day Change' },
];

/** Mock trading supports stocks and bond ETFs only. */
export const canPaperTrade = (item) => item?.type === 'stock' || item?.type === 'bond_etf';

const partyName = (p) => (p === 'D' ? 'Democrat' : p === 'R' ? 'Republican' : p || 'N/A');
const chamberName = (c) => (c === 'senate' ? 'Senate' : c === 'house' ? 'House' : 'N/A');

function SortHead({ col, sort, onSort }) {
  const on = sort.key === col.key;
  return (
    <th
      scope="col"
      className={col.left ? 'is-left' : undefined}
      aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button type="button" className="wlm-sort" onClick={() => onSort(col.key)}>
        {col.label}
        {on ? (
          <i
            className={`bi ${sort.dir === 'desc' ? 'bi-caret-down-fill' : 'bi-caret-up-fill'} is-on`}
            aria-hidden="true"
          />
        ) : null}
      </button>
    </th>
  );
}

/**
 * The row's actions, one definition for the overflow button and the right-click menu
 * (Dec 6 2026, shared context menu). Removing keeps the page's Undo toast.
 */
function useRowActionItems({ lists, activeListId, onMove, onStar, onRemove }) {
  const askSonar = useAskSonar();
  return (item) =>
    watchlistItemActions(item, {
      lists,
      activeListId,
      canPaperTrade,
      onOpenResearch: (it) =>
        window.location.assign(`/company-research?ticker=${encodeURIComponent(it.ticker)}`),
      onPingSonar: (it) => askSonar(sonarPrompt(it)),
      onMockTrade: (it) =>
        window.location.assign(`/trading/mock?symbol=${encodeURIComponent(it.ticker)}`),
      onStar,
      onMove,
      onRemove,
    });
}

function RowActions({ item, lists, activeListId, onMove, actionsFor }) {
  const label = item.type === 'politician' ? item.name : displayTicker(item.ticker);
  const others = lists.filter((l) => l.id !== activeListId);
  return (
    <div className="wlm-row-actions">
      {item.type === 'stock' ? (
        <Link
          data-native-button
          href={`/company-research?ticker=${encodeURIComponent(item.ticker)}`}
          className="wlm-icon-btn wlm-icon-btn--sm"
          aria-label={`Open ${label} in research`}
          title="Open in research"
        >
          <i className="bi bi-bar-chart-line" aria-hidden="true" />
        </Link>
      ) : null}
      {others.length ? (
        <Dropdown
          align="right"
          trigger={
            <span
              className="wlm-icon-btn wlm-icon-btn--sm"
              aria-label={`Move ${label} to another list`}
              title="Move to list"
            >
              <i className="bi bi-arrow-left-right" aria-hidden="true" />
            </span>
          }
        >
          {others.map((l) => (
            <MenuItem key={l.id} icon="bi-folder" onClick={() => onMove(item, l.id)}>
              {l.label}
            </MenuItem>
          ))}
        </Dropdown>
      ) : null}
      <ActionMenuButton
        className="wlm-icon-btn wlm-icon-btn--sm"
        label={`More actions for ${label}`}
        items={actionsFor(item)}
      />
    </div>
  );
}

/**
 * items          itemsForClass(activeList, classId, quotes)
 * listEmpty      the active list has no items in any class
 * smartOnly      the smart-only filter (set by the pulse row and smart card)
 */
export function SecuritiesTable({
  cls,
  items,
  listEmpty,
  loading,
  sparks,
  politicians,
  selectedKey,
  lists,
  activeListId,
  smartOnly,
  onSmartOnly,
  onSelect,
  onStar,
  onMove,
  onRemove,
  onAdd,
  onCreateRule,
}) {
  const [q, setQ] = useState('');
  const [starredOnly, setStarredOnly] = useState(false);
  const [sort, setSort] = useState({ key: null, dir: 'asc' });
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const isPol = cls.id === 'politicians';
  const actionsFor = useRowActionItems({ lists, activeListId, onMove, onStar, onRemove });

  useEffect(() => setPage(1), [q, starredOnly, smartOnly, sort, cls.id, activeListId]);
  useEffect(() => {
    setQ('');
    setSort({ key: null, dir: 'asc' });
    setExpanded(false);
  }, [cls.id, activeListId]);

  const onSort = (key) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  const view = paginate(
    sortItems(filterItems(items, { q, starredOnly, smartOnly }), sort.key, sort.dir),
    page,
  );
  /* Collapsed: the first rows of page one. The selected row is kept in view. */
  const collapsible = !expanded && view.pages === 1 && view.total > COLLAPSED_ROWS;
  let rows = view.rows;
  if (collapsible) {
    rows = view.rows.slice(0, COLLAPSED_ROWS);
    const sel = view.rows.find((it) => `${it.type}:${it.ticker}` === selectedKey);
    if (sel && !rows.includes(sel)) rows = [...rows.slice(0, COLLAPSED_ROWS - 1), sel];
  }

  let body;
  if (loading) {
    body = (
      <div className="wlm-skel-stack" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="wlm-skel wlm-skel--row" />
        ))}
      </div>
    );
  } else if (listEmpty) {
    body = (
      <EmptyState
        icon={null}
        className="wlm-empty-state"
        description="Add an asset to start monitoring, or let a smart rule find matches for you."
        action={
          <span className="wlm-row">
            <button
              data-native-button
              type="button"
              className="wlm-btn wlm-btn--accent"
              onClick={onAdd}
            >
              <i className="bi bi-plus-lg" aria-hidden="true" /> Add asset
            </button>
            <button
              data-native-button
              type="button"
              className="wlm-btn wlm-btn--outline"
              onClick={onCreateRule}
            >
              <i className="bi bi-lightning-charge" aria-hidden="true" /> Create smart watchlist
            </button>
          </span>
        }
      />
    );
  } else if (!items.length) {
    body = <EmptyClass cls={cls} onAdd={onAdd} />;
  } else if (!view.total) {
    body = (
      <p className="wlm-empty">
        No rows match.{' '}
        <button
          type="button"
          className="wlm-link"
          onClick={() => {
            setQ('');
            setStarredOnly(false);
            onSmartOnly(false);
          }}
        >
          Clear filters
        </button>
      </p>
    );
  } else {
    body = (
      <>
        <div className="wlm-table-scroll">
          <table className={`wlm-table wlm-table--sec${isPol ? ' is-pol' : ''}`}>
            <caption className="wlm-sr">
              {cls.label} in this watchlist, sortable by ticker, name, price and day change
            </caption>
            <thead>
              <tr>
                {isPol ? (
                  <>
                    <SortHead col={PRICED_COLS[1]} sort={sort} onSort={onSort} />
                    <th scope="col" className="is-left">
                      Party
                    </th>
                    <th scope="col" className="is-left">
                      Chamber
                    </th>
                    <th scope="col" className="is-left">
                      Latest Disclosure
                    </th>
                  </>
                ) : (
                  <>
                    {PRICED_COLS.map((c) => (
                      <SortHead key={c.key} col={c} sort={sort} onSort={onSort} />
                    ))}
                    <th scope="col" className="is-center">
                      1M Trend
                    </th>
                  </>
                )}
                <th scope="col" className="is-center">
                  Starred
                </th>
                <th scope="col" className="is-left">
                  Added Reason
                </th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <ContextMenu
              label="Watchlist row actions"
              items={(target) => {
                /* One delegated menu for the table: the row is found by its stable key,
                   so sorting, filtering and paging never target the wrong item. */
                const key = target.closest?.('tr[data-key]')?.getAttribute('data-key');
                const it = key ? rows.find((r) => `${r.type}:${r.ticker}` === key) : null;
                return it ? actionsFor(it) : [];
              }}
            >
              <tbody>
                {rows.map((it) => {
                  const key = `${it.type}:${it.ticker}`;
                  const on = key === selectedKey;
                  const added = addedLabel(it);
                  const pol = politicians?.[it.ticker];
                  const last = pol?.trades?.[0];
                  const label = it.type === 'politician' ? it.name : displayTicker(it.ticker);
                  return (
                    <tr
                      key={key}
                      data-key={key}
                      aria-selected={on}
                      className={on ? 'is-selected' : undefined}
                    >
                      {isPol ? (
                        <>
                          <th scope="row" className="is-left">
                            <button
                              data-native-button
                              type="button"
                              className="wlm-rowbtn wlm-rowbtn--name"
                              onClick={() => onSelect(it)}
                              aria-label={`Select ${label}`}
                            >
                              <span className="wlm-ellipsis" title={it.name}>
                                {it.name}
                              </span>
                            </button>
                          </th>
                          <td className="is-left">{partyName(pol?.party)}</td>
                          <td className="is-left">{chamberName(pol?.chamber)}</td>
                          <td className="is-left wlm-num">
                            {last ? `${last.disclosed || last.date}` : 'None on record'}
                          </td>
                        </>
                      ) : (
                        <>
                          <th scope="row" className="is-left">
                            <button
                              data-native-button
                              type="button"
                              className="wlm-rowbtn wlm-rowbtn--ticker"
                              onClick={() => onSelect(it)}
                              aria-label={`Select ${label}${it.name ? `, ${it.name}` : ''}`}
                            >
                              {label}
                            </button>
                          </th>
                          <td className="is-left">
                            <span className="wlm-ellipsis wlm-sec__name" title={it.name || ''}>
                              {it.name || 'N/A'}
                            </span>
                          </td>
                          <td className="wlm-num">{fmtUSD(it.price)}</td>
                          <td>
                            <Change value={it.changePct} />
                          </td>
                          <td className="is-center">
                            <Sparkline points={sparks?.[it.ticker]} width={60} height={18} />
                          </td>
                        </>
                      )}
                      <td className="is-center">
                        <button
                          data-native-button
                          type="button"
                          className="wlm-icon-btn wlm-icon-btn--star"
                          aria-pressed={!!it.starredAt}
                          aria-label={it.starredAt ? `Unstar ${label}` : `Star ${label}`}
                          onClick={() => onStar(it, !it.starredAt)}
                        >
                          <i
                            className={`bi ${it.starredAt ? 'bi-star-fill is-starred' : 'bi-star'}`}
                            aria-hidden="true"
                          />
                        </button>
                      </td>
                      <td className="is-left">
                        {added.smart ? (
                          <span className="wlm-added is-smart" title={added.text}>
                            <i
                              className="bi bi-lightning-charge-fill"
                              role="img"
                              aria-label="Added by a smart rule"
                            />
                            <span className="wlm-ellipsis">Smart: {added.text}</span>
                          </span>
                        ) : (
                          <span className="wlm-added">{added.text}</span>
                        )}
                      </td>
                      <td>
                        <RowActions
                          item={it}
                          lists={lists}
                          activeListId={activeListId}
                          onMove={onMove}
                          actionsFor={actionsFor}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </ContextMenu>
          </table>
        </div>
        {collapsible ? (
          <button type="button" className="wlm-sec__more" onClick={() => setExpanded(true)}>
            Showing {rows.length} of {view.total}. Show all
          </button>
        ) : null}
        {view.pages > 1 ? (
          <nav className="wlm-pager" aria-label="Table pages">
            <span className="wlm-xs wlm-muted wlm-num">
              Showing {view.from} to {view.to} of {view.total}
            </span>
            <button
              data-native-button
              type="button"
              className="wlm-btn wlm-btn--outline wlm-btn--sm"
              disabled={view.page <= 1}
              onClick={() => setPage(view.page - 1)}
            >
              <i className="bi bi-chevron-left" aria-hidden="true" /> Previous
            </button>
            <button
              data-native-button
              type="button"
              className="wlm-btn wlm-btn--outline wlm-btn--sm"
              disabled={view.page >= view.pages}
              onClick={() => setPage(view.page + 1)}
            >
              Next <i className="bi bi-chevron-right" aria-hidden="true" />
            </button>
          </nav>
        ) : null}
      </>
    );
  }

  return (
    <section id="wlm-securities" className="wlm-card wlm-sec" aria-labelledby="wlm-sec-h">
      <header className="wlm-card__head">
        <i className="bi bi-list-ul wlm-card__icon" aria-hidden="true" />
        <h2 id="wlm-sec-h" className="wlm-card__title">
          Watchlist securities{items.length ? ` (${items.length})` : ''}
        </h2>
        {!listEmpty && items.length ? (
          <div className="wlm-sec__tools">
            <label className="wlm-search ds-search">
              <i className="bi bi-search" aria-hidden="true" />
              <span className="wlm-sr">Search this list</span>
              <input
                type="search"
                className="wlm-input wlm-input--bare ds-search-input"
                placeholder={isPol ? 'Search members' : 'Search this list'}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <button
              type="button"
              className={`wlm-toggle${starredOnly ? ' is-on' : ''}`}
              aria-pressed={starredOnly}
              onClick={() => setStarredOnly((v) => !v)}
            >
              <i className={`bi ${starredOnly ? 'bi-star-fill' : 'bi-star'}`} aria-hidden="true" />{' '}
              Starred only
            </button>
            <button
              type="button"
              className={`wlm-toggle${smartOnly ? ' is-on' : ''}`}
              aria-pressed={smartOnly}
              onClick={() => onSmartOnly(!smartOnly)}
            >
              <i className="bi bi-lightning-charge" aria-hidden="true" /> Smart matches only
            </button>
          </div>
        ) : null}
      </header>
      {body}
    </section>
  );
}

export function EmptyClass({ cls, onAdd }) {
  return (
    <div className="wlm-empty-class">
      <p className="wlm-muted wlm-sm">No {cls.label.toLowerCase()} in this watchlist yet.</p>
      <button
        data-native-button
        type="button"
        className="wlm-btn wlm-btn--outline wlm-btn--sm"
        onClick={onAdd}
      >
        <i className="bi bi-plus-lg" aria-hidden="true" /> Add {cls.singular}
      </button>
    </div>
  );
}

export default SecuritiesTable;
