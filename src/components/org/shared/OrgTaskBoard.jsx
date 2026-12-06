'use client';

/**
 * OrgTaskBoard (Dec 6 2026): the shared Kanban board for organizational workflows.
 * docs/ui/EZANA_ORG_TASK_BOARD_SYSTEM.md.
 *
 * Presentation only. It never fetches, never decides permissions and never stores task
 * state. The host page passes its authorized records and three adapters:
 *   card(item)   -> { id, columnId, title, identifier?, kind?, status?, due?, people?,
 *                     labels?, progress?, flags?, searchText? }
 *   moves(item)  -> the moves this viewer may make: [{ id, label, icon?, columnId, run?,
 *                     open?, needs? }]. Advisory: the server still authorizes.
 *   onMove(item, move) -> Promise<{ ok, error? }>: the host calls its existing endpoint
 *                     and reloads authoritative data; the card only moves when the data
 *                     does. A move with `open` opens the existing detail form instead.
 *
 * Every move is reachable without dragging: the card's action menu (button, right-click,
 * long press, Shift+F10) lists them. Dragging is a mouse shortcut over the same moves, and
 * a column that is not a valid target for the dragged card refuses the drop.
 */
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Spinner } from '@/components/ds/Spinner';
import { ActionMenuButton, ContextMenu } from '@/components/ui/context-menu';
import './org-task-board.css';

const NO_ITEMS = [];

function Card({
  item,
  view,
  moves,
  pending,
  dragging,
  compact,
  onOpen,
  onMove,
  onDragStart,
  onDragEnd,
  menuExtra,
}) {
  const busy = pending === view.id;
  const items = () => [
    onOpen && {
      id: 'open',
      label: 'Open',
      icon: 'bi-box-arrow-up-right',
      onSelect: () => onOpen(item),
    },
    ...moves.map((m, i) => ({
      id: `move:${m.id}`,
      label: m.open ? `${m.label}…` : m.label,
      description: m.needs ? `Opens the form: needs ${m.needs}` : undefined,
      icon: m.icon || 'bi-arrow-right',
      divider: i === 0 && Boolean(onOpen),
      disabled: Boolean(pending),
      onSelect: () => onMove(item, m),
    })),
    ...(menuExtra ? menuExtra(item) : []),
  ];
  const canDrag = moves.length > 0 && !pending;
  return (
    <ContextMenu label={`Actions for ${view.title}`} items={items}>
      <article
        className={`otb-card${busy ? ' is-pending' : ''}${dragging ? ' is-dragging' : ''}`}
        data-tone={view.status?.tone || undefined}
        draggable={canDrag}
        onDragStart={(e) => onDragStart(e, item)}
        onDragEnd={onDragEnd}
        aria-busy={busy || undefined}
      >
        <div className="otb-card__top">
          {view.identifier ? <span className="otb-card__id">{view.identifier}</span> : null}
          {view.kind ? <span className="otb-card__kind">{view.kind}</span> : null}
          <span className="otb-card__menu">
            {busy ? (
              <Spinner size={14} label="Saving" />
            ) : (
              <ActionMenuButton
                label={`Actions for ${view.title}`}
                items={items}
                icon="bi-three-dots"
              />
            )}
          </span>
        </div>
        <button
          type="button"
          data-native-button
          className="otb-card__open"
          onClick={() => onOpen?.(item)}
        >
          <span className="otb-card__title">{view.title}</span>
        </button>
        {!compact && view.labels?.length ? (
          <ul className="otb-card__labels" aria-label="Labels">
            {view.labels.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : null}
        <div className="otb-card__meta">
          {view.status ? (
            <span className="otb-status" data-tone={view.status.tone || undefined}>
              {view.status.icon ? (
                <i className={`bi ${view.status.icon}`} aria-hidden="true" />
              ) : null}
              {view.status.label}
            </span>
          ) : null}
          {!compact && view.progress ? (
            <span className="otb-card__progress">{view.progress}</span>
          ) : null}
          {view.flags?.map((f) => (
            <span key={f.label} className="otb-flag" title={f.title || f.label}>
              <i className={`bi ${f.icon}`} aria-hidden="true" />
              {f.label}
            </span>
          ))}
          <span className="otb-card__spacer" />
          {view.due ? <span className="otb-card__due">{view.due}</span> : null}
          {view.people ? <span className="otb-card__people">{view.people}</span> : null}
        </div>
      </article>
    </ContextMenu>
  );
}
const MemoCard = memo(Card);

export function OrgTaskBoard({
  items = NO_ITEMS,
  columns,
  card,
  moves = () => NO_ITEMS,
  onMove,
  onOpen,
  menuExtra,
  filters = NO_ITEMS,
  status = 'ready',
  error = null,
  onRetry,
  context,
  actions,
  label = 'Task board',
  searchPlaceholder = 'Search the board',
  emptyColumn = 'Nothing here',
  emptyBoard = 'No items yet.',
}) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [compact, setCompact] = useState(false);
  const [pending, setPending] = useState(null);
  const [notice, setNotice] = useState(null);
  const [drag, setDrag] = useState(null); // { id, targets: Set }
  const [over, setOver] = useState(null);
  const dragItem = useRef(null);

  const views = useMemo(() => {
    const map = new Map();
    for (const it of items) map.set(it, card(it));
    return map;
  }, [items, card]);

  const shown = useMemo(() => {
    const term = q.trim().toLocaleLowerCase();
    const f = filters.find((x) => x.id === filter);
    return items.filter((it) => {
      if (f && !f.test(it)) return false;
      if (!term) return true;
      const v = views.get(it);
      return String(v.searchText ?? `${v.title} ${v.identifier || ''}`)
        .toLocaleLowerCase()
        .includes(term);
    });
  }, [items, views, q, filter, filters]);

  const byColumn = useMemo(() => {
    const out = Object.fromEntries(columns.map((c) => [c.id, []]));
    for (const it of shown) {
      const v = views.get(it);
      (out[v.columnId] || (out[v.columnId] = [])).push(it);
    }
    return out;
  }, [shown, views, columns]);

  const run = useCallback(
    async (item, move) => {
      if (!move || pending) return;
      const v = card(item);
      if (move.open || !onMove) {
        onMove?.(item, move);
        return;
      }
      setPending(v.id);
      setNotice(null);
      let res;
      try {
        res = await onMove(item, move);
      } catch {
        res = { ok: false, error: null };
      }
      setPending(null);
      setNotice(
        res?.ok
          ? { tone: 'ok', text: `${v.title}: ${move.label.toLowerCase()} done.` }
          : {
              tone: 'error',
              text: `${move.label} did not go through for "${v.title}"${res?.error ? `: ${res.error}` : '. Nothing was changed.'}`,
            },
      );
    },
    [pending, card, onMove],
  );

  const onDragStart = useCallback(
    (e, item) => {
      const list = moves(item);
      if (!list.length || pending) {
        e.preventDefault();
        return;
      }
      dragItem.current = item;
      const v = card(item);
      setDrag({ id: v.id, targets: new Set(list.map((m) => m.columnId)) });
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(v.id));
    },
    [moves, card, pending],
  );
  const endDrag = useCallback(() => {
    dragItem.current = null;
    setDrag(null);
    setOver(null);
  }, []);
  const onDrop = (e, col) => {
    e.preventDefault();
    const item = dragItem.current;
    endDrag();
    if (!item) return;
    const v = card(item);
    if (v.columnId === col.id && !moves(item).some((m) => m.columnId === col.id && m.run)) return;
    const list = moves(item).filter((m) => m.columnId === col.id);
    const move = list.find((m) => m.run) || list[0];
    if (!move) {
      setNotice({ tone: 'error', text: `"${v.title}" cannot move to ${col.label}.` });
      return;
    }
    run(item, move);
  };

  const filterOptions = filters.length ? [{ id: 'all', label: 'All' }, ...filters] : [];

  return (
    <section className={`otb${compact ? ' otb--compact' : ''}`} aria-label={label}>
      <div className="otb-toolbar">
        <div className="otb-toolbar__context">
          {context}
          <span className="otb-count">
            {shown.length === items.length
              ? `${items.length} items`
              : `${shown.length} of ${items.length}`}
          </span>
        </div>
        <div className="otb-toolbar__controls">
          {filterOptions.length ? (
            <div className="otb-filters" role="group" aria-label="Filter">
              {filterOptions.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  data-native-button
                  className={filter === f.id ? 'is-active' : undefined}
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          ) : null}
          <label className="otb-search">
            <i className="bi bi-search" aria-hidden="true" />
            <span className="otb-sr">{searchPlaceholder}</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
            />
          </label>
          <button
            type="button"
            data-native-button
            className={`otb-compact${compact ? ' is-active' : ''}`}
            aria-pressed={compact}
            onClick={() => setCompact((c) => !c)}
          >
            <i
              className={`bi ${compact ? 'bi-arrows-expand' : 'bi-arrows-collapse'}`}
              aria-hidden="true"
            />
            Compact
          </button>
          {actions}
        </div>
      </div>

      <p
        className={`otb-notice${notice?.tone === 'error' ? ' is-error' : ''}`}
        role={notice?.tone === 'error' ? 'alert' : 'status'}
        aria-live="polite"
      >
        {notice ? (
          <>
            <i
              className={`bi ${notice.tone === 'error' ? 'bi-exclamation-circle' : 'bi-check2-circle'}`}
              aria-hidden="true"
            />
            <span>{notice.text}</span>
            <button
              type="button"
              data-native-button
              className="otb-link"
              onClick={() => setNotice(null)}
            >
              Dismiss
            </button>
          </>
        ) : null}
      </p>

      {status === 'loading' ? (
        <p className="otb-state">
          <Spinner size={14} /> Loading the board
        </p>
      ) : status === 'error' ? (
        <p className="otb-state" role="alert">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" />{' '}
          {error || 'The board could not be loaded.'}
          {onRetry ? (
            <button type="button" data-native-button className="otb-link" onClick={onRetry}>
              Retry
            </button>
          ) : null}
        </p>
      ) : !items.length ? (
        <p className="otb-state">{emptyBoard}</p>
      ) : (
        <div className="otb-scroll" tabIndex={0} aria-label={`${label} columns`}>
          <div className="otb-columns" style={{ '--otb-cols': columns.length }}>
            {columns.map((col) => {
              const list = byColumn[col.id] || NO_ITEMS;
              const target = drag ? drag.targets.has(col.id) : null;
              return (
                <section
                  key={col.id}
                  className={`otb-col${drag ? (target ? ' is-target' : ' is-blocked') : ''}${over === col.id ? ' is-over' : ''}`}
                  aria-labelledby={`otb-col-${col.id}`}
                  onDragOver={(e) => {
                    if (!drag || !target) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (over !== col.id) setOver(col.id);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget))
                      setOver((o) => (o === col.id ? null : o));
                  }}
                  onDrop={(e) => onDrop(e, col)}
                >
                  <header className="otb-col__head">
                    <h3 id={`otb-col-${col.id}`}>{col.label}</h3>
                    <span className="otb-col__count" aria-label={`${list.length} items`}>
                      {list.length}
                    </span>
                  </header>
                  {col.hint ? <p className="otb-col__hint">{col.hint}</p> : null}
                  <div className="otb-col__stack">
                    {list.length ? (
                      list.map((it) => {
                        const v = views.get(it);
                        return (
                          <MemoCard
                            key={v.id}
                            item={it}
                            view={v}
                            moves={moves(it)}
                            pending={pending}
                            dragging={drag?.id === v.id}
                            compact={compact}
                            onOpen={onOpen}
                            onMove={run}
                            onDragStart={onDragStart}
                            onDragEnd={endDrag}
                            menuExtra={menuExtra}
                          />
                        );
                      })
                    ) : (
                      <p className="otb-col__empty">{emptyColumn}</p>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

export default OrgTaskBoard;
