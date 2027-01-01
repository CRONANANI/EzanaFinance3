'use client';

/**
 * Watchlist securities (Market Monitor 2.0, Nov 2026): one table for every
 * priced asset on the active list (Jan 1 2027: of every class), and the same
 * table for the members of Congress on it, which have other columns.
 *
 * Rows come from the pure helpers in watchlist-view.js:
 *   paginate(sortItems(filterItems(items, { q, starredOnly, smartOnly }), key, dir), page)
 * The Added Reason column is addedLabel(item): "Manual", or the stored smart
 * reason, never one composed here. Sparklines come from useSparklines.
 *
 * Dec 27 2026: the shared money table (52px rows, one figure per column). It renders as
 * one table (Ticker, Name, Price, Day Change, 1M Trend,
 * Starred, Added Reason, Actions; politicians swap the price columns for
 * party, chamber and latest disclosure). The per-row Buy button left the row
 * face: the same mock-trading link lives in the row menu ("Buy in mock
 * trading"). The table opens on the first rows with "Show all", then pages.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ActionButton, Dropdown, MenuItem } from '@/components/ds';
import { Card, EmptyState, Pager, Skeleton, cx, k } from '@/components/dashboard/kit';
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
import { Sparkline } from '@/components/charts/Sparkline';
import { Change } from './MonitorParts';

/** Rows shown before "Show all" (the wireframe's compact view). */
const COLLAPSED_ROWS = 6;

const PRICED_COLS = [
  { key: 'ticker', label: 'Ticker', left: true },
  { key: 'name', label: 'Name', left: true },
  { key: 'price', label: 'Price' },
  { key: 'changePct', label: 'Day change' },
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
      className={col.left ? undefined : 'ds-num'}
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
          className="ds-act ds-act--sm ds-act--icon"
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
              className="ds-act ds-act--sm ds-act--icon"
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
        className="ds-act ds-act--sm ds-act--icon"
        label={`More actions for ${label}`}
        items={actionsFor(item)}
      />
    </div>
  );
}

/**
 * kind           'assets' | 'politicians'
 * items          the list's rows of that kind, with quotes
 * listEmpty      the active list has no items in any class
 * smartOnly      the smart-only filter (also set by the smart card)
 */
export function SecuritiesTable({
  kind,
  title,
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
  const isPol = kind === 'politicians';
  const actionsFor = useRowActionItems({ lists, activeListId, onMove, onStar, onRemove });

  useEffect(() => setPage(1), [q, starredOnly, smartOnly, sort, activeListId]);
  useEffect(() => {
    setQ('');
    setSort({ key: null, dir: 'asc' });
    setExpanded(false);
  }, [activeListId]);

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
    body = <Skeleton rows={6} height={36} gap={16} />;
  } else if (listEmpty) {
    body = (
      <EmptyState
        icon="bi-bookmark"
        message="Add an asset to start monitoring, or let a smart rule find matches for you."
        action={
          <span className="wlm-row">
            <ActionButton size="sm" icon="bi-plus-lg" onClick={onAdd}>
              Add asset
            </ActionButton>
            <ActionButton size="sm" icon="bi-lightning-charge" onClick={onCreateRule}>
              Create smart rule
            </ActionButton>
          </span>
        }
      />
    );
  } else if (!view.total) {
    body = (
      <p className={k.note}>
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
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroll area must be reachable by keyboard */}
        <div
          className={cx(k.scrollX, 'wlm-sec__scroll')}
          role="region"
          aria-label={`${title} table`}
          tabIndex={0}
        >
          <table className="ds-table ds-table--finance wlm-sec__table">
            <caption className={k.srOnly}>
              {isPol
                ? 'Members of Congress on this watchlist, sortable by name'
                : 'Assets on this watchlist, sortable by ticker, name, price and day change'}
            </caption>
            <thead>
              <tr>
                {isPol ? (
                  <>
                    <SortHead
                      col={{ ...PRICED_COLS[1], label: 'Member' }}
                      sort={sort}
                      onSort={onSort}
                    />
                    <th scope="col">Party</th>
                    <th scope="col">Chamber</th>
                    <th scope="col">Latest disclosure</th>
                  </>
                ) : (
                  <>
                    {PRICED_COLS.map((c) => (
                      <SortHead key={c.key} col={c} sort={sort} onSort={onSort} />
                    ))}
                    <th scope="col" className={k.r}>
                      Trend (1M)
                    </th>
                  </>
                )}
                <th scope="col" className="is-center">
                  Starred
                </th>
                <th scope="col">Added reason</th>
                <th scope="col" className={k.r}>
                  Actions
                </th>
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
                          <th scope="row">
                            <button
                              data-native-button
                              type="button"
                              className="wlm-pick"
                              onClick={() => onSelect(it)}
                              aria-label={`Select ${label}`}
                            >
                              <span className="wlm-ellipsis" title={it.name}>
                                {it.name}
                              </span>
                            </button>
                          </th>
                          <td>{partyName(pol?.party)}</td>
                          <td>{chamberName(pol?.chamber)}</td>
                          <td className={k.num}>
                            {last ? `${last.disclosed || last.date}` : 'None on record'}
                          </td>
                        </>
                      ) : (
                        <>
                          <th scope="row">
                            <button
                              data-native-button
                              type="button"
                              className={cx(k.ticker, 'wlm-pick')}
                              onClick={() => onSelect(it)}
                              aria-label={`Select ${label}${it.name ? `, ${it.name}` : ''}`}
                            >
                              {label}
                            </button>
                          </th>
                          <td>
                            <span className="wlm-sec__name" title={it.name || undefined}>
                              {it.name || 'N/A'}
                            </span>
                          </td>
                          <td className={cx('ds-num', k.strong)}>{fmtUSD(it.price)}</td>
                          <td className="ds-num">
                            <Change value={it.changePct} />
                          </td>
                          <td className={k.r}>
                            <Sparkline points={sparks?.[it.ticker]} />
                          </td>
                        </>
                      )}
                      <td className="is-center">
                        <button
                          data-native-button
                          type="button"
                          className="ds-act ds-act--sm ds-act--icon"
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
                      <td>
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
                      <td className={k.r}>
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
        <div className={k.tableFoot}>
          <span>
            Showing{' '}
            {collapsible
              ? `${rows.length} of ${view.total}`
              : `${view.from} to ${view.to} of ${view.total}`}
          </span>
          {collapsible ? (
            <ActionButton size="sm" onClick={() => setExpanded(true)}>
              Show all {view.total}
            </ActionButton>
          ) : (
            <Pager
              page={view.page - 1}
              count={view.pages}
              onPage={(p) => setPage(p + 1)}
              label="Table pages"
            />
          )}
        </div>
      </>
    );
  }

  return (
    <Card
      id={isPol ? 'wlm-members' : 'wlm-securities'}
      title={title}
      titleExtra={items.length ? <span className={k.count}>({items.length})</span> : null}
      tools={
        !listEmpty && items.length ? (
          <>
            <label className="wlm-find">
              <i className="bi bi-search" aria-hidden="true" />
              <span className={k.srOnly}>Search this list</span>
              <input
                type="search"
                placeholder={isPol ? 'Search members' : 'Search this list'}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <ActionButton
              size="sm"
              icon={starredOnly ? 'bi-star-fill' : 'bi-star'}
              aria-pressed={starredOnly}
              onClick={() => setStarredOnly((v) => !v)}
            >
              Starred only
            </ActionButton>
            <ActionButton
              size="sm"
              icon="bi-lightning-charge"
              aria-pressed={smartOnly}
              onClick={() => onSmartOnly(!smartOnly)}
            >
              Smart matches only
            </ActionButton>
          </>
        ) : null
      }
    >
      {body}
    </Card>
  );
}

export default SecuritiesTable;
