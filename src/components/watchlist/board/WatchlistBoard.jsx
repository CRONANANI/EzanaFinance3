'use client';

/**
 * The watchlist board (Dec 31 2026): six columns side by side, one watchlist each. A column is the
 * list's name over five rows; the rest of the list scrolls inside it. Columns the member has not
 * used carry a suggested list under its name. More than six lists turn pages, and the filter keeps
 * the lists that hold one kind of asset.
 *
 * Used by the Dashboard (DashboardWatchlists) and the Watchlist page. Data comes in as props; the
 * helpers are in src/lib/watchlist/board.js. Every name and row is a link to the Watchlist page,
 * which `onOpen` may answer in place.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ActionButton, AssetLogo, Dropdown, MenuItem } from '@/components/ds';
import { ErrorState, Pager, Signed, Skeleton, cx, k } from '@/components/dashboard/kit';
import { displayTicker } from '@/lib/watchlist/asset-classes';
import { fmtSignedPct, fmtUSD, isNum } from '@/lib/watchlist/watchlist-view';
import {
  BOARD_FILTERS,
  BOARD_SIZE,
  boardLists,
  boardSuggestions,
  watchlistHref,
} from '@/lib/watchlist/board';
import s from './watchlist-board.module.css';

const VISIBLE_ROWS = 5;

function Row({ list, item, onOpen }) {
  const politician = item.type === 'politician';
  const symbol = displayTicker(item.ticker);
  const listed = item.type === 'stock' || item.type === 'bond_etf';
  return (
    <li>
      <Link
        href={watchlistHref(list, item)}
        className={s.row}
        onClick={(e) => onOpen?.(e, list, item)}
      >
        <AssetLogo
          ticker={politician ? item.name || '?' : symbol}
          src={listed ? undefined : null}
          size={24}
        />
        <span className={s.id}>
          <span className={cx(s.symbol, !politician && k.num)}>
            {politician ? item.name : symbol}
          </span>
          <span className={s.name}>{politician ? 'Member of Congress' : item.name}</span>
        </span>
        {politician ? null : (
          <span className={cx(s.figures, k.num)}>
            <span>{isNum(item.price) ? fmtUSD(item.price) : 'N/A'}</span>
            <Signed value={item.changePct}>{fmtSignedPct(item.changePct)}</Signed>
          </span>
        )}
      </Link>
    </li>
  );
}

function ListColumn({ list, rows, smart, active, onOpen }) {
  const scrolls = rows.length > VISIBLE_ROWS;
  return (
    <section className={s.column} aria-label={list.label} data-active={active || undefined}>
      <h3 className={s.head}>
        <Link
          href={watchlistHref(list)}
          className={s.title}
          aria-current={active ? 'true' : undefined}
          title={list.label}
          onClick={(e) => onOpen?.(e, list, null)}
        >
          {smart ? <i className="bi bi-lightning-charge" aria-hidden="true" /> : null}
          <span>{list.label}</span>
          {smart ? <span className={k.srOnly}>, smart watchlist</span> : null}
        </Link>
        <span className={cx(s.count, k.num)}>
          {rows.length}
          <span className={k.srOnly}> assets</span>
        </span>
      </h3>
      {rows.length ? (
        <ul
          className={s.rows}
          /* A region that scrolls has to be reachable from the keyboard. */
          tabIndex={scrolls ? 0 : undefined}
          aria-label={`${list.label}, ${rows.length} assets`}
        >
          {rows.map((item) => (
            <Row key={`${item.type}:${item.ticker}`} list={list} item={item} onOpen={onOpen} />
          ))}
        </ul>
      ) : (
        <div className={s.empty}>
          <p>Nothing in this list yet.</p>
          <ActionButton
            size="sm"
            icon="bi-plus-lg"
            href={watchlistHref(list)}
            onClick={(e) => onOpen?.(e, list, null, { add: true })}
          >
            Add assets
          </ActionButton>
        </div>
      )}
    </section>
  );
}

function SuggestedColumn({ suggestion, onCreate }) {
  return (
    <section className={s.column} aria-label={`Suggested watchlist: ${suggestion.label}`}>
      <h3 className={s.head}>
        <span className={cx(s.title, s.suggested)}>
          <span>{suggestion.label}</span>
        </span>
        <span className={s.count}>Suggested</span>
      </h3>
      <div className={s.empty}>
        <ActionButton
          size="sm"
          icon="bi-plus-lg"
          aria-label={`Create a ${suggestion.label} watchlist`}
          onClick={() => onCreate(suggestion)}
        >
          Create list
        </ActionButton>
      </div>
    </section>
  );
}

function FilterMenu({ value, onChange, align }) {
  const current = BOARD_FILTERS.find((f) => f.id === value) || BOARD_FILTERS[0];
  const on = value !== 'all';
  return (
    <Dropdown
      align={align}
      trigger={
        <span className={cx('ds-act ds-act--secondary', on && s.filterOn)}>
          <i className="bi bi-funnel" aria-hidden="true" />
          {on ? current.label : 'Filter watchlists'}
        </span>
      }
    >
      {BOARD_FILTERS.map((f) => (
        <MenuItem
          key={f.id}
          role="menuitemradio"
          aria-checked={f.id === value}
          icon={f.id === value ? 'bi-check-lg' : f.icon}
          className={f.id === value ? s.menuOn : undefined}
          onClick={() => onChange(f.id)}
        >
          {f.label}
        </MenuItem>
      ))}
    </Dropdown>
  );
}

/**
 * lists         useWatchlists() lists
 * quotes        useQuotes() quotes for their symbols
 * activeId      the list the page below is showing (Watchlist page)
 * title         visible heading (Dashboard); without one the board is named for screen readers
 * tools         controls on the right of the first row
 * onOpen        (event, list, item | null, { add }) => void, to answer a link in place
 * onCreate      (suggestion) => void
 */
export function WatchlistBoard({
  lists,
  quotes,
  activeId = null,
  loading = false,
  error = null,
  onRetry,
  title,
  tools,
  onOpen,
  onCreate,
}) {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const shown = boardLists(lists, filter, { quotes });
  const pages = Math.max(1, Math.ceil(shown.length / BOARD_SIZE));
  const at = Math.min(page, pages - 1);
  const cards = shown.slice(at * BOARD_SIZE, (at + 1) * BOARD_SIZE);
  const suggestions = boardSuggestions(lists, filter, BOARD_SIZE - cards.length);

  /* The open list is on the page that shows, also when it was opened from a link. */
  const activeAt = shown.findIndex((c) => c.list.id === activeId);
  useEffect(() => {
    if (activeAt >= 0) setPage(Math.floor(activeAt / BOARD_SIZE));
  }, [activeAt]);

  const filterMenu = (
    <FilterMenu
      value={filter}
      align={title ? 'right' : 'left'}
      onChange={(id) => {
        setFilter(id);
        setPage(0);
      }}
    />
  );
  const failed = Boolean(error) && !lists.length;

  return (
    <section
      className={k.card}
      data-tour="watchlist-board"
      aria-label={title ? undefined : 'My watchlists'}
      aria-labelledby={title ? 'wlb-title' : undefined}
    >
      <div className={k.cardHead}>
        {title ? (
          <h2 id="wlb-title" className={k.cardTitle}>
            {title}
          </h2>
        ) : (
          filterMenu
        )}
        <div className={k.headTools}>
          {title ? filterMenu : null}
          {tools}
        </div>
      </div>

      {failed ? (
        <ErrorState message="Your watchlists could not load." onRetry={onRetry} />
      ) : (
        <div className={s.board}>
          {loading && !lists.length ? (
            Array.from({ length: BOARD_SIZE }, (_, i) => (
              <div key={i} className={s.column}>
                <Skeleton rows={VISIBLE_ROWS + 1} height={32} gap={12} />
              </div>
            ))
          ) : (
            <>
              {cards.map(({ list, rows, smart }) => (
                <ListColumn
                  key={list.id}
                  list={list}
                  rows={rows}
                  smart={smart}
                  active={list.id === activeId}
                  onOpen={onOpen}
                />
              ))}
              {suggestions.map((sg) => (
                <SuggestedColumn key={sg.label} suggestion={sg} onCreate={onCreate} />
              ))}
            </>
          )}
          {!loading && !cards.length && !suggestions.length ? (
            <p className={s.none} role="status">
              No watchlist matches this filter.
            </p>
          ) : null}
        </div>
      )}
      {pages > 1 ? (
        <div className={k.tableFoot}>
          <span>
            {at * BOARD_SIZE + 1} to {at * BOARD_SIZE + cards.length} of {shown.length} watchlists
          </span>
          <Pager page={at} count={pages} onPage={setPage} label="Watchlist pages" />
        </div>
      ) : null}
    </section>
  );
}

export default WatchlistBoard;
