'use client';

/**
 * The Command Center canvas. It opens blank, with one empty-state card and a
 * plus button. The plus opens the card picker (CardPickerModal), where a
 * member adds cards from any Team Hub page. Placed cards sit on a 12-column
 * canvas and can be:
 *   - moved by their grip (pointer, or arrow keys on the grip),
 *   - resized from the corner (width snaps to columns, height to 10px; arrow
 *     keys on the handle, Escape restores the natural height),
 *   - removed from their bar or from the picker.
 *
 * The layout model and the card chrome are the dataset hub canvas's
 * (datasets/hub/canvas): the same pure layout functions and the same hcv-
 * styles, so both canvases behave alike. The layout is saved in this browser
 * per council and per member.
 *
 * What a card shows follows the member's role twice over: the picker only
 * lists cards the role may place, and every card's data comes from the same
 * server routes as its page, which scope the response to the member.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ds';
import { OrgKpiToggle } from '@/components/org/shared/OrgPageTop';
import { useKpisShown } from '@/components/org/shared/useOrgWorkspace';
import { useOrg } from '@/contexts/OrgContext';
import {
  COLS,
  addCard,
  moveCard,
  removeCard,
  resizeCard,
  sanitizeLayout,
} from '@/components/datasets/hub/canvas/layout-model';
import { NewTaskDialog } from '../NewTaskDialog';
import { CanvasSources, useSources, useSource } from './sources';
import { CanvasEmptyState } from './CanvasEmptyState';
import { CardPickerModal } from './CardPickerModal';
import '@/components/datasets/hub/canvas/hub-canvas.css';
import './command-canvas.css';
import { DEMO_COUNCIL_LABEL } from '@/lib/org-demo/council';

/* The card that holds the council's key figures. Folding them away takes the card off the canvas
   until they are shown again; its place and size stay saved. */
const KPI_CARD = 'cc-kpis';

const FLIP_MS = 240;
const VERSION = 1;
const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const storageKey = (id) => `ezana:org-command-center:v${VERSION}:${id}`;
function readStored(id) {
  try {
    const raw = window.localStorage.getItem(storageKey(id));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeStored(id, layout) {
  try {
    window.localStorage.setItem(storageKey(id), JSON.stringify(layout));
  } catch {
    /* best effort: the layout still works for this visit */
  }
}

/* ── Toolbar: shown once the canvas has cards ────────────────────────────── */

function CanvasToolbar({ onAdd, showSample, onToggleSample, switcher, hasKpis, kpisShown }) {
  const sources = useSources();
  const cc = useSource('cc');
  const { canManage, orgData } = useOrg();
  const [taskOpen, setTaskOpen] = useState(false);
  const list = Object.values(sources);
  const sampleAvailable = list.some((s) => s.sampleAvailable);
  const sampleActive = list.some((s) => s.sampleActive);
  const tasks = cc ? cc.resource('tasks') : null;
  const viewerId = tasks?.data?.viewer?.userId || orgData?.member?.user_id || null;
  const mayCreate = Boolean(cc) && canManage && (tasks?.data?.viewer?.canManage ?? true);

  const breaches = Number(cc?.resource('summary')?.data?.statStrip?.openViolations) || 0;

  return (
    <div className="occ-toolbar">
      {hasKpis && <OrgKpiToggle page="command-center" />}
      {hasKpis && !kpisShown && canManage && breaches > 0 && (
        <span className="otop__alert">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" />
          {breaches} open {breaches === 1 ? 'breach' : 'breaches'}
        </span>
      )}
      <div className="tcc-actions__context">
        {sampleActive && <span className="tcc-sample">{DEMO_COUNCIL_LABEL}</span>}
        {sampleAvailable && (
          <button type="button" className="tcc-textbtn" onClick={onToggleSample}>
            {showSample ? 'Show council data' : 'Show sample content'}
          </button>
        )}
      </div>
      {switcher}
      <Link href="/org-team-hub/meetings" className="tcc-link">
        Fund calendar
      </Link>
      {mayCreate && (
        <button type="button" className="tcc-textbtn" onClick={() => setTaskOpen(true)}>
          New task
        </button>
      )}
      <Button variant="primary" size="sm" icon="bi-plus-lg" onClick={onAdd}>
        Add cards
      </Button>
      {mayCreate && (
        <NewTaskDialog
          open={taskOpen}
          onClose={() => setTaskOpen(false)}
          onCreate={cc.createTask}
          roster={cc.roster}
          onLoadRoster={cc.loadRoster}
          viewerId={viewerId}
          sample={cc.sampleActive}
        />
      )}
    </div>
  );
}

/* ── Canvas ──────────────────────────────────────────────────────────────── */

/**
 * @param {{
 *   cards: Array<object>,      the cards this member may place (cards.jsx)
 *   layoutId: string|null,     council and member, for saving the layout
 *   enabled: boolean,          the member context has loaded
 *   wantHealth: boolean,
 *   sampleViewer: boolean,
 *   switcher: React.ReactNode, the council switcher (renders nothing for one council)
 * }} props
 */
export function CommandCanvas({ cards, layoutId, enabled, wantHealth, sampleViewer, switcher }) {
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const [kpisShown] = useKpisShown('command-center');
  const [layout, setLayout] = useState([]);
  const [ready, setReady] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showSample, setShowSample] = useState(true);
  const [dragId, setDragId] = useState(null);
  const [resizingId, setResizingId] = useState(null);
  const [flashId, setFlashId] = useState(null);
  const [announce, setAnnounce] = useState('');

  const gridRef = useRef(null);
  const itemRefs = useRef(new Map());
  const prevRects = useRef(null);
  const drag = useRef(null);
  const resize = useRef(null);
  const rafResize = useRef(0);
  const loadedFor = useRef(null);
  const layoutRef = useRef(layout);

  const place = useCallback(
    (next, { persist = false } = {}) => {
      layoutRef.current = next;
      setLayout(next);
      if (persist && layoutId) writeStored(layoutId, next);
    },
    [layoutId],
  );
  const commit = useCallback((next) => place(next, { persist: true }), [place]);

  /* Load the saved layout once the member (and so the role) is known, and
     again on a council switch. Cards the role may no longer place drop out. */
  useLayoutEffect(() => {
    if (!enabled || !layoutId || loadedFor.current === layoutId) return;
    loadedFor.current = layoutId;
    const stored = readStored(layoutId);
    place(stored ? sanitizeLayout(stored, cards, 'member') : []);
    setReady(true);
  }, [enabled, layoutId, cards, place]);

  /* The data sources the placed cards need: a page's data loads only while
     one of its cards is on the canvas. */
  const needed = useMemo(
    () => new Set(layout.map((i) => byId.get(i.id)?.source).filter(Boolean)),
    [layout, byId],
  );

  /* ── FLIP: other cards glide to their new slots after a change ─────────── */
  const snapshot = useCallback(() => {
    const m = new Map();
    itemRefs.current.forEach((el, id) => {
      if (el) m.set(id, el.getBoundingClientRect());
    });
    prevRects.current = m;
  }, []);

  function applyDragTransform() {
    const d = drag.current;
    const el = d && itemRefs.current.get(d.id);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const naturalLeft = r.left - d.tx;
    const naturalTop = r.top - d.ty;
    d.tx = d.px - d.ox - naturalLeft;
    d.ty = d.py - d.oy - naturalTop;
    el.style.transform = `translate3d(${d.tx}px, ${d.ty}px, 0)`;
  }

  useLayoutEffect(() => {
    const before = prevRects.current;
    prevRects.current = null;
    if (!before || reducedMotion()) {
      if (drag.current) applyDragTransform();
      return;
    }
    itemRefs.current.forEach((el, id) => {
      const was = before.get(id);
      if (!el || !was || id === drag.current?.id) return;
      const now = el.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      void el.offsetWidth;
      el.style.transition = `transform ${FLIP_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      el.style.transform = '';
    });
    if (drag.current) applyDragTransform();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  const titleOf = (id) => byId.get(id)?.title || 'Card';

  /* ── move ──────────────────────────────────────────────────────────────── */
  const onGripPointerDown = (id, e) => {
    if (e.button !== 0) return;
    const el = itemRefs.current.get(id);
    if (!el) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = el.getBoundingClientRect();
    drag.current = {
      id,
      ox: e.clientX - r.left,
      oy: e.clientY - r.top,
      px: e.clientX,
      py: e.clientY,
      tx: 0,
      ty: 0,
      overId: null,
      lockUntil: 0,
    };
    el.style.transition = 'none';
    setDragId(id);
  };

  const onGripPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    d.px = e.clientX;
    d.py = e.clientY;
    applyDragTransform();
    const now = performance.now();
    if (now < d.lockUntil) return;
    const under = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((n) => n.closest?.('[data-hcv-id]'))
      .find((n) => n && n.getAttribute('data-hcv-id') !== d.id);
    const overId = under?.getAttribute('data-hcv-id') || null;
    if (!overId) {
      d.overId = null;
      return;
    }
    if (overId === d.overId) return;
    d.overId = overId;
    const prev = layoutRef.current;
    const from = prev.findIndex((i) => i.id === d.id);
    const to = prev.findIndex((i) => i.id === overId);
    if (from < 0 || to < 0) return;
    snapshot();
    d.lockUntil = now + FLIP_MS;
    place(moveCard(prev, from, to));
  };

  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const el = itemRefs.current.get(d.id);
    if (el) {
      el.style.transition = reducedMotion()
        ? 'none'
        : `transform ${FLIP_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      el.style.transform = '';
    }
    setDragId(null);
    const now = layoutRef.current;
    if (layoutId) writeStored(layoutId, now);
    const idx = now.findIndex((i) => i.id === d.id);
    setAnnounce(`${titleOf(d.id)} moved to position ${idx + 1} of ${now.length}.`);
  };

  const onGripKeyDown = (id, e) => {
    const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
    const fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight';
    if (!back && !fwd) return;
    e.preventDefault();
    const from = layout.findIndex((i) => i.id === id);
    const to = from + (fwd ? 1 : -1);
    if (from < 0 || to < 0 || to >= layout.length) return;
    snapshot();
    const next = moveCard(layout, from, to);
    commit(next);
    setAnnounce(`${titleOf(id)} moved to position ${to + 1} of ${next.length}.`);
    requestAnimationFrame(() => itemRefs.current.get(id)?.querySelector('.hcv-grip')?.focus());
  };

  /* ── resize ────────────────────────────────────────────────────────────── */
  const onResizePointerDown = (id, e) => {
    if (e.button !== 0) return;
    const el = itemRefs.current.get(id);
    const grid = gridRef.current;
    if (!el || !grid) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = el.getBoundingClientRect();
    const cs = window.getComputedStyle(grid);
    const gap = parseFloat(cs.columnGap || cs.gap || '20') || 20;
    const single = cs.gridTemplateColumns.split(' ').length < COLS;
    const colW = (grid.clientWidth - gap * (COLS - 1)) / COLS;
    resize.current = { id, x: e.clientX, y: e.clientY, w: r.width, h: r.height, gap, colW, single };
    setResizingId(id);
  };

  const onResizePointerMove = (e) => {
    const s = resize.current;
    if (!s) return;
    const px = e.clientX;
    const py = e.clientY;
    cancelAnimationFrame(rafResize.current);
    rafResize.current = requestAnimationFrame(() => {
      const width = s.w + (px - s.x);
      const w = s.single ? undefined : Math.round((width + s.gap) / (s.colW + s.gap));
      const h = Math.round((s.h + (py - s.y)) / 10) * 10;
      place(resizeCard(layoutRef.current, cards, s.id, { w, h }));
    });
  };

  const endResize = () => {
    const s = resize.current;
    if (!s) return;
    resize.current = null;
    cancelAnimationFrame(rafResize.current);
    setResizingId(null);
    if (layoutId) writeStored(layoutId, layoutRef.current);
  };

  const onResizeKeyDown = (id, e) => {
    const item = layout.find((i) => i.id === id);
    const el = itemRefs.current.get(id);
    if (!item || !el) return;
    const height = () => item.h ?? Math.round(el.getBoundingClientRect().height);
    let patch = null;
    if (e.key === 'ArrowLeft') patch = { w: item.w - 1 };
    else if (e.key === 'ArrowRight') patch = { w: item.w + 1 };
    else if (e.key === 'ArrowUp') patch = { h: height() - 40 };
    else if (e.key === 'ArrowDown') patch = { h: height() + 40 };
    else if (e.key === 'Escape' || e.key === 'Delete') patch = { h: null };
    if (!patch) return;
    e.preventDefault();
    commit(resizeCard(layout, cards, id, patch));
  };

  /* ── add / remove ──────────────────────────────────────────────────────── */
  function focusCard(id) {
    requestAnimationFrame(() => {
      const el = itemRefs.current.get(id);
      if (!el) return;
      el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
      setFlashId(id);
      window.setTimeout(() => setFlashId((f) => (f === id ? null : f)), 1400);
    });
  }

  const add = (id) => {
    if (layoutRef.current.some((i) => i.id === id)) return;
    snapshot();
    commit(addCard(layoutRef.current, cards, id));
    setAnnounce(`${titleOf(id)} added to your Command Center.`);
    focusCard(id);
  };

  const remove = (id) => {
    snapshot();
    commit(removeCard(layoutRef.current, id));
    setAnnounce(`${titleOf(id)} removed. Add it back with Add cards.`);
  };

  const placed = useMemo(() => new Set(layout.map((i) => i.id)), [layout]);
  const empty = ready && layout.length === 0;

  return (
    <CanvasSources
      needed={needed}
      enabled={enabled}
      wantHealth={wantHealth}
      sampleViewer={sampleViewer}
      showSample={showSample}
    >
      <div className={`occ-root${ready ? ' is-ready' : ''}`}>
        {layout.length > 0 ? (
          <CanvasToolbar
            onAdd={() => setPickerOpen(true)}
            showSample={showSample}
            onToggleSample={() => setShowSample((v) => !v)}
            switcher={switcher}
            hasKpis={layout.some((i) => i.id === KPI_CARD)}
            kpisShown={kpisShown}
          />
        ) : switcher ? (
          <div className="occ-toolbar">{switcher}</div>
        ) : null}

        {empty ? (
          <CanvasEmptyState
            tall
            className="occ-empty--canvas"
            title="Your Command Center is empty"
            text="Add component cards from any Team Hub page, then move and resize them to build the view you want. Each card shows what your role can see."
            action={
              <Button variant="primary" icon="bi-plus-lg" onClick={() => setPickerOpen(true)}>
                Add cards
              </Button>
            }
          />
        ) : (
          <div
            ref={gridRef}
            className={`hcv-grid occ-grid${dragId ? ' is-dragging' : ''}${
              resizingId ? ' is-resizing' : ''
            }`}
            role="list"
            aria-label="Command Center cards"
          >
            {layout.map((item, index) => {
              const card = byId.get(item.id);
              if (!card || (item.id === KPI_CARD && !kpisShown)) return null;
              const { Card } = card;
              const style = { '--hcv-span': item.w };
              if (item.h) style.height = `${item.h}px`;
              return (
                <div
                  key={item.id}
                  role="listitem"
                  data-hcv-id={item.id}
                  ref={(el) => {
                    if (el) itemRefs.current.set(item.id, el);
                    else itemRefs.current.delete(item.id);
                  }}
                  className={`hcv-item occ-item${item.h ? ' has-h' : ''}${
                    dragId === item.id ? ' is-drag' : ''
                  }${resizingId === item.id ? ' is-resize' : ''}${
                    flashId === item.id ? ' is-flash' : ''
                  }`}
                  style={style}
                >
                  <div className="hcv-bar">
                    <button
                      type="button"
                      className="hcv-btn hcv-grip"
                      aria-label={`Move ${card.title}. Position ${index + 1} of ${layout.length}. Use arrow keys to move.`}
                      title="Drag to move"
                      onPointerDown={(e) => onGripPointerDown(item.id, e)}
                      onPointerMove={onGripPointerMove}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      onKeyDown={(e) => onGripKeyDown(item.id, e)}
                    >
                      <i className="bi bi-grip-vertical" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="hcv-btn"
                      aria-label={`Remove ${card.title}`}
                      title="Remove card"
                      onClick={() => remove(item.id)}
                    >
                      <i className="bi bi-x-lg" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="hcv-body">
                    <Card />
                  </div>

                  <button
                    type="button"
                    className="hcv-resize"
                    aria-label={`Resize ${card.title}. Left and right change width, up and down change height, Escape restores the natural height.`}
                    title="Drag to resize"
                    onPointerDown={(e) => onResizePointerDown(item.id, e)}
                    onPointerMove={onResizePointerMove}
                    onPointerUp={endResize}
                    onPointerCancel={endResize}
                    onKeyDown={(e) => onResizeKeyDown(item.id, e)}
                  >
                    <i className="bi bi-arrows-angle-expand" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <p className="hcv-sr" aria-live="polite">
          {announce}
        </p>

        <CardPickerModal
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          cards={cards}
          placed={placed}
          onAdd={add}
          onRemove={remove}
        />
      </div>
    </CanvasSources>
  );
}

export default CommandCanvas;
