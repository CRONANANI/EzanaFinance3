/**
 * The watchlist board (Dec 31 2026): six columns, one watchlist each, at the top of the Dashboard
 * and the Watchlist page. Pure helpers: which lists a filter keeps, which of their rows it shows,
 * and the suggested lists that fill the columns the member has not used.
 * Tested by scripts/check-watchlist-monitor.mjs.
 */
import { ASSET_CLASSES, classIdOfType } from '@/lib/watchlist/asset-classes';
import { BIG_MOVE_PCT, itemsForClass, writeUrlState } from '@/lib/watchlist/watchlist-view';

export const BOARD_SIZE = 6;

/** What the filter menu offers. A class keeps the lists that hold it and shows only those rows. */
export const BOARD_FILTERS = [
  { id: 'all', label: 'All watchlists', icon: 'bi-grid' },
  ...ASSET_CLASSES.map((c) => ({ id: c.id, label: c.label, icon: c.icon })),
  { id: 'starred', label: 'Starred assets', icon: 'bi-star' },
  { id: 'movers', label: `Moving ${BIG_MOVE_PCT}% or more today`, icon: 'bi-activity' },
  { id: 'smart', label: 'Smart watchlists', icon: 'bi-lightning-charge' },
];

/* The names are ones the New watchlist dialog can suggest companies for; the others open it on
   the right kind of asset. */
export const SUGGESTED_LISTS = [
  { label: 'AI leaders', kind: 'stock' },
  { label: 'Congress trades', kind: 'politician' },
  { label: 'Major crypto', kind: 'crypto' },
  { label: 'Precious metals', kind: 'commodity' },
  { label: 'Treasury bonds', kind: 'bond_etf' },
  { label: 'Dividend income', kind: 'stock' },
  { label: 'Semiconductors', kind: 'stock' },
  { label: 'Defense', kind: 'stock' },
  { label: 'Healthcare', kind: 'stock' },
  { label: 'Big tech', kind: 'stock' },
  { label: 'Corporate bonds', kind: 'bond_etf' },
  { label: 'Energy commodities', kind: 'commodity' },
];

const isClass = (id) => ASSET_CLASSES.some((c) => c.id === id);
const nameKey = (label) =>
  String(label || '')
    .trim()
    .toLowerCase();

/** Every row of a list, of every class, with quotes merged in and starred rows first. */
function rowsOf(list, quotes) {
  const rows = ASSET_CLASSES.flatMap((c) => itemsForClass(list, c.id, quotes));
  return [...rows.filter((r) => r.starredAt), ...rows.filter((r) => !r.starredAt)];
}

/** The lists a filter keeps, in the member's order: [{ list, rows, smart }]. */
export function boardLists(lists, filter, { quotes = {} } = {}) {
  return (lists || [])
    .map((list) => {
      const all = rowsOf(list, quotes);
      const rows = isClass(filter)
        ? all.filter((r) => classIdOfType(r.type) === filter)
        : filter === 'starred'
          ? all.filter((r) => r.starredAt)
          : filter === 'movers'
            ? all.filter((r) => r.changePct != null && Math.abs(r.changePct) >= BIG_MOVE_PCT)
            : all;
      return { list, rows, smart: Boolean(list.smart?.enabled) };
    })
    .filter((c) => (filter === 'all' ? true : filter === 'smart' ? c.smart : c.rows.length > 0));
}

/** Suggested lists for `count` empty columns: of the filter's class, and never one they have. */
export function boardSuggestions(lists, filter, count) {
  if (count <= 0 || (filter !== 'all' && !isClass(filter))) return [];
  const have = new Set((lists || []).map((l) => nameKey(l.label)));
  return SUGGESTED_LISTS.filter(
    (s) => !have.has(nameKey(s.label)) && (filter === 'all' || classIdOfType(s.kind) === filter),
  ).slice(0, count);
}

/** The Watchlist page opened on a list, or on one row of it. */
export function watchlistHref(list, item = null) {
  const qs = writeUrlState('', {
    listId: list.id,
    classId: item ? classIdOfType(item.type) : firstClass(list),
    symbol: item ? String(item.ticker).toUpperCase() : null,
  });
  return `/watchlist${qs ? `?${qs}` : ''}`;
}

/** The first class a list holds something of, so opening it never lands on an empty tab. */
export function firstClass(list) {
  const held = new Set((list?.stocks || []).map((i) => classIdOfType(i.type)));
  return ASSET_CLASSES.find((c) => held.has(c.id))?.id || 'stocks';
}
