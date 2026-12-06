'use client';

/**
 * Ezana context menu (Dec 6 2026). docs/ui/EZANA_CONTEXT_MENU_SYSTEM.md.
 *
 * One shared menu for right-click, long press, Shift+F10 / the ContextMenu key, and the
 * visible overflow button, so every action has a discoverable route and one definition.
 *
 *   <ContextMenu label={`Actions for ${row.title}`} items={actions}>
 *     <li>...row...</li>
 *   </ContextMenu>
 *   <ActionMenuButton label={`More actions for ${row.title}`} items={actions} />
 *
 * `items` is an array, or a function of the element under the pointer (one delegated menu
 * for a whole list: read a data attribute, look the resource up by its stable id).
 * Item shape (src/lib/ui/context-menu-core.js, normalizeItems):
 *   { id, label, description?, icon? ('bi-...'), shortcut? ('mod+c', shown only),
 *     checked?, type? ('radio'|'checkbox'), danger?, disabled?, divider?, keepOpen?,
 *     hidden?, submenu?: Item[], onSelect?() }
 *
 * The menu is presentation only: it never decides permissions and never calls the
 * database. Pages pass the actions the viewer may take, built from server-supplied rights;
 * the server still authorises every operation. Destructive items open the page's existing
 * confirmation, they never act on selection alone.
 *
 * Adapted from the Affect UI Context Menu reference: JSX instead of TypeScript, Bootstrap
 * Icons instead of Hugeicons, Ezana tokens (src/styles/context-menu.css, loaded once from
 * the root layout) instead of injected styles, a portal (React 18 has no style hoisting),
 * the top layer when the browser supports popovers, and a bottom sheet with drill-in
 * submenus for a long press on a phone.
 */
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  PRESS_MS,
  SWALLOW_MS,
  TYPEAHEAD_MS,
  computePlacement,
  firstEnabled,
  formatShortcut,
  hasSelectionWithin,
  isMenuKey,
  keepsNativeMenu,
  lastEnabled,
  movedTooFar,
  nextEnabled,
  normalizeItems,
  typeaheadMatch,
} from '@/lib/ui/context-menu-core';

const FOCUSABLE =
  'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
const SHEET_MAX_WIDTH = 640;

/* ------------------------------------------------------------------ helpers */

function mergeRefs(...refs) {
  return (el) => {
    for (const r of refs) {
      if (typeof r === 'function') r(el);
      else if (r && typeof r === 'object') r.current = el;
    }
  };
}

const supportsPopover = () =>
  typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;
function showLayer(el) {
  if (!supportsPopover() || !el?.isConnected) return;
  try {
    if (!el.matches(':popover-open')) el.showPopover();
  } catch {
    /* already shown or not a popover */
  }
}
function hideLayer(el) {
  if (!supportsPopover() || !el?.isConnected) return;
  try {
    if (el.matches(':popover-open')) el.hidePopover();
  } catch {
    /* gone */
  }
}

/** After a pick the focus goes back, unless the action moved it (a dialog, a field). */
function refocusLater(back) {
  window.setTimeout(() => {
    const now = document.activeElement;
    if (back?.isConnected && (!now || now === document.body)) back.focus({ preventScroll: true });
  });
}

function place(el, rect, side, align, gap) {
  el.style.maxHeight = '';
  const p = computePlacement({
    rect,
    w: el.offsetWidth,
    h: el.offsetHeight,
    vw: document.documentElement.clientWidth || window.innerWidth,
    vh: window.innerHeight,
    side,
    align,
    gap,
  });
  el.style.top = `${p.top}px`;
  el.style.left = `${p.left}px`;
  if (p.maxHeight) el.style.maxHeight = `${p.maxHeight}px`;
  el.dataset.side = p.side;
  el.dataset.align = p.align;
}

const pointRect = (x, y) => ({ top: y, bottom: y, left: x, right: x, width: 0, height: 0 });

/* ------------------------------------------------------------------ one level */

function MenuLevel({ id, items, labelledBy, label, sheet, onPick, onClose, onBack, autoFocus }) {
  const uid = useId();
  const list = useRef(null);
  const [active, setActive] = useState(-1);
  const [sub, setSub] = useState(null); // { index, focus }
  const typed = useRef({ text: '', at: 0 });
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const rowAt = (i) => list.current?.querySelector(`:scope > [data-index="${i}"]`) || null;
  const focusIndex = useCallback((i) => {
    if (i < 0) return;
    const row = list.current?.querySelector(`:scope > [data-index="${i}"]`);
    if (!row) return;
    row.focus({ preventScroll: true });
    row.scrollIntoView?.({ block: 'nearest' });
  }, []);

  useEffect(() => {
    if (autoFocus === 'first') focusIndex(firstEnabled(items));
    else if (autoFocus === 'list') list.current?.focus({ preventScroll: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openSub = (index, focus) => {
    window.clearTimeout(timer.current);
    setSub({ index, focus });
  };
  const closeSub = () => {
    const at = sub?.index;
    setSub(null);
    if (at != null) focusIndex(at);
  };

  const activate = (i, keyboard) => {
    const item = items[i];
    if (!item || item.disabled) return;
    if (item.submenu) {
      if (sub?.index === i && !keyboard && !sheet) setSub(null);
      else openSub(i, keyboard || sheet);
      return;
    }
    if (!item.keepOpen) onPick();
    item.onSelect?.();
  };

  const onKeyDown = (e) => {
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    const cur = active;
    const item = cur >= 0 ? items[cur] : null;
    switch (e.key) {
      case 'ArrowDown':
        stop();
        if (sub) setSub(null);
        return focusIndex(nextEnabled(items, cur < 0 ? -1 : cur, 1));
      case 'ArrowUp':
        stop();
        if (sub) setSub(null);
        return focusIndex(cur < 0 ? lastEnabled(items) : nextEnabled(items, cur, -1));
      case 'Home':
      case 'PageUp':
        stop();
        return focusIndex(firstEnabled(items));
      case 'End':
      case 'PageDown':
        stop();
        return focusIndex(lastEnabled(items));
      case 'ArrowRight':
        if (item?.submenu && !item.disabled) {
          stop();
          openSub(cur, true);
        }
        return undefined;
      case 'ArrowLeft':
        if (onBack) {
          stop();
          onBack();
        }
        return undefined;
      case 'Escape':
        stop();
        return onBack ? onBack() : onClose('now');
      case 'Enter':
      case ' ':
        stop();
        if (e.key === ' ' && Date.now() - typed.current.at < TYPEAHEAD_MS) {
          typed.current.text += ' ';
          return undefined;
        }
        return activate(cur, true);
      case 'Tab':
        return onClose('now');
      default:
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
          stop();
          const now = Date.now();
          typed.current.text =
            now - typed.current.at > TYPEAHEAD_MS ? e.key : typed.current.text + e.key;
          typed.current.at = now;
          focusIndex(typeaheadMatch(items, typed.current.text, cur));
        }
        return undefined;
    }
  };

  const subItems = sub ? items[sub.index]?.submenu : null;

  /* Sheet: a submenu replaces the list, with a Back row (no side panels on a phone). */
  if (sheet && subItems) {
    return (
      <MenuLevel
        key={`sheet-${sub.index}`}
        id={`${uid}-drill`}
        items={[
          {
            id: '__back',
            label: 'Back',
            icon: 'bi-chevron-left',
            keepOpen: true,
            onSelect: closeSub,
          },
          ...subItems,
        ]}
        label={items[sub.index]?.label}
        sheet
        onPick={onPick}
        onClose={onClose}
        onBack={closeSub}
        autoFocus="first"
      />
    );
  }

  return (
    <>
      <div
        ref={list}
        id={id}
        className="ezcm__list"
        role="menu"
        aria-orientation="vertical"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          const i = Number(e.target?.dataset?.index);
          setActive(Number.isInteger(i) && e.target.parentElement === list.current ? i : -1);
        }}
        onPointerLeave={() => {
          window.clearTimeout(timer.current);
          if (
            list.current?.contains(document.activeElement) &&
            document.activeElement !== list.current
          ) {
            list.current.focus({ preventScroll: true });
          }
        }}
      >
        {items.map((item, i) => {
          const choice = item.checked !== undefined && !item.submenu;
          const role = !choice
            ? 'menuitem'
            : item.type === 'checkbox'
              ? 'menuitemcheckbox'
              : 'menuitemradio';
          const isOpen = sub?.index === i;
          return [
            item.divider ? <span key={`d${i}`} className="ezcm__sep" role="separator" /> : null,
            <div
              key={item.id || `${i}-${item.label}`}
              className="ezcm__item"
              role={role}
              tabIndex={-1}
              data-index={i}
              data-id={item.id || undefined}
              aria-checked={choice ? Boolean(item.checked) : undefined}
              aria-disabled={item.disabled || undefined}
              aria-haspopup={item.submenu ? 'menu' : undefined}
              aria-expanded={item.submenu ? isOpen : undefined}
              aria-controls={item.submenu && isOpen ? `${uid}-sub-list` : undefined}
              aria-describedby={item.description ? `${uid}-desc-${i}` : undefined}
              data-danger={item.danger || undefined}
              data-rich={item.description ? '' : undefined}
              data-open={isOpen || undefined}
              onPointerDown={(e) => e.preventDefault()}
              onPointerMove={(e) => {
                if (e.pointerType === 'touch') return;
                const row = e.currentTarget;
                if (item.disabled) {
                  if (document.activeElement !== list.current)
                    list.current?.focus({ preventScroll: true });
                  return;
                }
                if (document.activeElement !== row) row.focus({ preventScroll: true });
                if (item.submenu && !isOpen && !sheet) {
                  window.clearTimeout(timer.current);
                  timer.current = window.setTimeout(() => openSub(i, false), 90);
                } else if (!item.submenu && sub) {
                  window.clearTimeout(timer.current);
                  timer.current = window.setTimeout(() => setSub(null), 220);
                }
              }}
              onClick={(e) => activate(i, e.detail === 0)}
            >
              {item.icon ? <i className={`bi ${item.icon} ezcm__icon`} aria-hidden="true" /> : null}
              <span className="ezcm__label">
                <span className="ezcm__text" title={item.label}>
                  {item.label}
                </span>
                {item.description ? (
                  <span className="ezcm__desc" id={`${uid}-desc-${i}`}>
                    {item.description}
                  </span>
                ) : null}
              </span>
              {item.shortcut ? (
                <kbd className="ezcm__kbd">{formatShortcut(item.shortcut)}</kbd>
              ) : null}
              {item.submenu ? (
                <i className="bi bi-chevron-right ezcm__more" aria-hidden="true" />
              ) : null}
              {choice ? (
                <i
                  className={`bi ${item.checked ? 'bi-check-lg' : ''} ezcm__check`}
                  aria-hidden="true"
                />
              ) : null}
            </div>,
          ];
        })}
      </div>
      {subItems && !sheet ? (
        <SubPanel
          id={`${uid}-sub`}
          listId={`${uid}-sub-list`}
          row={() => rowAt(sub.index)}
          items={subItems}
          focus={sub.focus}
          label={items[sub.index]?.label}
          onEnter={() => window.clearTimeout(timer.current)}
          onBack={closeSub}
          onPick={onPick}
          onClose={onClose}
        />
      ) : null}
    </>
  );
}

function SubPanel({ id, listId, row, items, focus, label, onEnter, onBack, onPick, onClose }) {
  const panel = useRef(null);
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return undefined;
    showLayer(el);
    const update = () => {
      const r = row()?.getBoundingClientRect();
      if (!r) return;
      const rect = { top: r.top - 4, bottom: r.bottom + 4, left: r.left - 4, right: r.right + 4 };
      const rtl = getComputedStyle(el).direction === 'rtl';
      place(el, rect, rtl ? 'left' : 'right', 'start', 4);
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      hideLayer(el);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={panel}
      id={id}
      className="ezcm ezcm__panel"
      data-sub=""
      popover="manual"
      onPointerEnter={onEnter}
    >
      <MenuLevel
        key={focus ? 'kb' : 'ptr'}
        id={listId}
        items={items}
        label={label}
        onPick={onPick}
        onClose={onClose}
        onBack={onBack}
        autoFocus={focus ? 'first' : undefined}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ the panel */

/**
 * at: { x, y } for a pointer or keyboard point, or { rect } for an anchored button.
 */
function MenuPanel({ at, items, title, label, width, className, onClose }) {
  const uid = useId();
  const panel = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = `${uid}-title`;
  const sheet = at.sheet;

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return undefined;
    showLayer(el);
    if (sheet) return () => hideLayer(el);
    const rtl = at.target ? getComputedStyle(at.target).direction === 'rtl' : false;
    const update = () =>
      at.rect
        ? place(el, at.rect, 'bottom', rtl ? 'start' : 'end', 4)
        : place(el, pointRect(at.x, at.y), 'bottom', rtl ? 'end' : 'start', 0);
    update();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      hideLayer(el);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* A press elsewhere, a scroll that moves the target, a resize or leaving the window closes it. */
  useEffect(() => {
    const inside = (t) =>
      t instanceof Node &&
      Boolean(panel.current?.contains(t) || document.getElementById(`${uid}-root`)?.contains(t));
    const inAnyMenu = (t) => t instanceof Element && Boolean(t.closest('.ezcm__panel'));
    const down = (e) => {
      if (!inside(e.target) && !inAnyMenu(e.target)) closeRef.current(false);
    };
    const scroll = (e) => {
      const t = e.target;
      if (inside(t) || inAnyMenu(t)) return;
      if (t === document || (t instanceof Node && at.target && t.contains(at.target)))
        closeRef.current(false);
    };
    const away = () => closeRef.current(false);
    document.addEventListener('pointerdown', down, true);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', away);
    window.addEventListener('blur', away);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', away);
      window.removeEventListener('blur', away);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stop = (e) => e.stopPropagation();
  return createPortal(
    <>
      {sheet ? (
        <div className="ezcm__scrim" aria-hidden="true" onPointerDown={() => onClose(false)} />
      ) : null}
      <div
        ref={panel}
        id={`${uid}-root`}
        className={['ezcm', 'ezcm__panel', sheet ? 'ezcm__panel--sheet' : null, className]
          .filter(Boolean)
          .join(' ')}
        popover="manual"
        style={width != null && !sheet ? { width, maxWidth: 'calc(100vw - 16px)' } : undefined}
        onClick={stop}
        onDoubleClick={stop}
        onPointerDown={stop}
        onMouseDown={stop}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {title || sheet ? (
          <span className="ezcm__title" id={titleId}>
            {title || label}
          </span>
        ) : null}
        <MenuLevel
          id={`${uid}-menu`}
          items={items}
          labelledBy={title || sheet ? titleId : undefined}
          label={label}
          sheet={sheet}
          onPick={() => onClose(true)}
          onClose={onClose}
          autoFocus={at.keyboard ? 'first' : 'list'}
        />
      </div>
    </>,
    document.body,
  );
}

/* ------------------------------------------------------------------ public API */

/** Use the bottom sheet for a touch long press on a narrow screen. */
const wantsSheet = (touch) =>
  touch && typeof window !== 'undefined' && window.innerWidth < SHEET_MAX_WIDTH;

/**
 * Right-click, long press, Shift+F10 and the ContextMenu key on one element (a row, a card,
 * or a whole list with `items` as a function of the target). No items: the browser's own
 * menu shows. Inputs, editable content, text selections and [data-native-context-menu]
 * keep the browser menu.
 */
export function ContextMenu({
  children,
  items,
  title,
  label = 'Actions',
  'aria-label': ariaLabel,
  disabled = false,
  onOpenChange,
  width,
  menuClassName,
}) {
  const area = useRef(null);
  const [at, setAt] = useState(null);
  const count = useRef(0);
  const handled = useRef(0);
  const press = useRef(null);
  const report = useRef(onOpenChange);
  report.current = onOpenChange;
  const name = ariaLabel || label;

  const build = (target) => normalizeItems(typeof items === 'function' ? items(target) : items);

  const openAt = (x, y, target, { keyboard = false, touch = false } = {}) => {
    if (disabled) return false;
    const list = build(target);
    if (!list.length) return false;
    const root = area.current;
    const now = document.activeElement;
    const hit = target.closest?.(FOCUSABLE);
    const back =
      now && root?.contains(now)
        ? now
        : hit && root?.contains(hit)
          ? hit
          : root && root.tabIndex >= 0
            ? root
            : null;
    setAt({
      x,
      y,
      target,
      back,
      keyboard,
      sheet: wantsSheet(touch),
      items: list,
      n: ++count.current,
    });
    report.current?.(true, target);
    return true;
  };

  const close = (focusBack) => {
    const back = at?.back ?? null;
    if (focusBack === 'now') back?.focus({ preventScroll: true });
    setAt(null);
    report.current?.(false, null);
    if (focusBack === true) refocusLater(back);
  };

  const endPress = () => {
    window.clearTimeout(press.current?.timer);
    press.current = null;
  };
  useEffect(() => () => window.clearTimeout(press.current?.timer), []);

  if (!isValidElement(children)) return children ?? null;
  const own = children.props || {};
  const childRef = children.ref ?? own.ref;
  const call = (n, e) => own[n]?.(e);
  const wrap = (n, mine) => (e) => {
    call(n, e);
    if (!e.defaultPrevented) mine(e);
  };

  const area$ = cloneElement(children, {
    ref: mergeRefs(area, childRef),
    style: disabled ? own.style : { WebkitTouchCallout: 'none', ...own.style },
    onContextMenu: wrap('onContextMenu', (e) => {
      if (Date.now() - handled.current < SWALLOW_MS) {
        e.preventDefault();
        return;
      }
      const target = e.target;
      if (disabled || keepsNativeMenu(target) || hasSelectionWithin(area.current)) return;
      const touch = Boolean(press.current);
      endPress();
      if (openAt(e.clientX, e.clientY, target, { touch })) {
        e.preventDefault();
        if (touch) handled.current = Date.now();
      }
    }),
    onKeyDown: wrap('onKeyDown', (e) => {
      if (!isMenuKey(e) || disabled) return;
      const target = e.target;
      if (keepsNativeMenu(target)) return;
      const r = target.getBoundingClientRect();
      const rtl = getComputedStyle(target).direction === 'rtl';
      const x = rtl ? r.right - Math.min(12, r.width / 2) : r.left + Math.min(12, r.width / 2);
      if (openAt(x, r.top + Math.min(r.height, 26), target, { keyboard: true })) {
        e.preventDefault();
        handled.current = Date.now();
      }
    }),
    onPointerDown: wrap('onPointerDown', (e) => {
      endPress();
      if (e.pointerType !== 'touch' || disabled || keepsNativeMenu(e.target)) return;
      const target = e.target;
      const { clientX: x, clientY: y } = e;
      press.current = {
        x,
        y,
        timer: window.setTimeout(() => {
          press.current = null;
          if (openAt(x, y, target, { touch: true })) handled.current = Date.now();
        }, PRESS_MS),
      };
    }),
    onPointerMove: wrap('onPointerMove', (e) => {
      const p = press.current;
      if (p && movedTooFar(p.x, p.y, e.clientX, e.clientY)) endPress();
    }),
    onPointerUp: wrap('onPointerUp', endPress),
    onPointerCancel: wrap('onPointerCancel', endPress),
    onScroll: wrap('onScroll', endPress),
    onClickCapture: (e) => {
      // The lift that ends a long press does not also press what is under the finger.
      if (Date.now() - handled.current < SWALLOW_MS) {
        e.preventDefault();
        e.stopPropagation();
      }
      call('onClickCapture', e);
    },
  });

  return (
    <>
      {area$}
      {at && at.items.length ? (
        <MenuPanel
          key={at.n}
          at={at}
          items={at.items}
          title={title}
          label={name}
          width={width}
          className={menuClassName}
          onClose={close}
        />
      ) : null}
    </>
  );
}

/**
 * The visible route to the same actions: an icon button that opens the menu under itself.
 * Pass the same `items` the row's ContextMenu gets.
 */
export function ActionMenuButton({
  items,
  label,
  icon = 'bi-three-dots',
  title,
  className,
  menuTitle,
  width,
  disabled = false,
  children,
}) {
  const btn = useRef(null);
  const [at, setAt] = useState(null);
  const count = useRef(0);
  const list = normalizeItems(typeof items === 'function' ? items(btn.current) : items);
  if (!list.length) return null;

  const open = (keyboard) => {
    const el = btn.current;
    if (!el || disabled) return;
    const r = el.getBoundingClientRect();
    const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    setAt({
      rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
      target: el,
      back: el,
      keyboard,
      sheet: wantsSheet(Boolean(touch)),
      items: list,
      n: ++count.current,
    });
  };
  const close = (focusBack) => {
    setAt(null);
    if (focusBack === 'now') btn.current?.focus({ preventScroll: true });
    if (focusBack === true) refocusLater(btn.current);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        data-native-button
        className={['ezcm-trigger', className].filter(Boolean).join(' ')}
        aria-label={label}
        title={title || label}
        aria-haspopup="menu"
        aria-expanded={Boolean(at)}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          if (at) close(false);
          else open(e.detail === 0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !at) {
            e.preventDefault();
            open(true);
          }
        }}
      >
        {children || <i className={`bi ${icon}`} aria-hidden="true" />}
      </button>
      {at ? (
        <MenuPanel
          key={at.n}
          at={at}
          items={at.items}
          title={menuTitle}
          label={label}
          width={width}
          onClose={close}
        />
      ) : null}
    </>
  );
}

export { normalizeItems, formatShortcut };
