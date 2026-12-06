/**
 * Context menu core (Dec 6 2026). Pure helpers shared by the ContextMenu component
 * (src/components/ui/context-menu.jsx) and its tests. No React, no DOM globals except
 * where a function takes an element.
 *
 * Adapted from the Affect UI Context Menu reference: same placement rules, same key
 * handling, same type-ahead, rewritten in plain JavaScript for this app.
 */

/** How long a finger rests before a long press opens the menu, and how far it may drift. */
export const PRESS_MS = 500;
export const SLOP_PX = 10;
/** A browser contextmenu event that follows our own open (keyboard, long press) is swallowed. */
export const SWALLOW_MS = 600;
/** Type-ahead resets after this pause. */
export const TYPEAHEAD_MS = 700;
/** Viewport gutter the panel never crosses. */
export const EDGE_PAD = 8;

/** Shift+F10 and the ContextMenu key open the menu from the keyboard. */
export const isMenuKey = (e) =>
  e?.key === 'ContextMenu' || (Boolean(e?.shiftKey) && e?.key === 'F10');

/**
 * Elements that keep the browser's own menu: text fields (paste, spelling, autofill),
 * editable content, and anything marked data-native-context-menu (charts with their own
 * drag and zoom, links where the browser's "open in new tab" matters).
 */
export const NATIVE_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [data-native-context-menu]';
export const keepsNativeMenu = (el) => Boolean(el?.closest?.(NATIVE_SELECTOR));

/** A text selection inside the area keeps the browser menu, so copy still works. */
export function hasSelectionWithin(root, win = typeof window !== 'undefined' ? window : null) {
  const sel = win?.getSelection?.();
  if (!sel || sel.isCollapsed || !sel.rangeCount || !root) return false;
  const node = sel.anchorNode;
  return Boolean(node && root.contains(node) && String(sel).trim().length > 0);
}

/**
 * Normalise an item list: drop falsy and hidden entries, drop leading, trailing and
 * doubled dividers, recurse into submenus, and drop submenus that end up empty.
 * Item shape:
 *   { id, label, description?, icon? ('bi-...'), shortcut?, checked?, type? ('radio'|'checkbox'),
 *     danger?, disabled?, divider?, keepOpen?, hidden?, submenu?: Item[], onSelect?() }
 * `divider: true` draws a line above the item. A bare { divider: true } with no label is a
 * separator row and is folded into the next item.
 */
export function normalizeItems(items) {
  const list = Array.isArray(items) ? items : [];
  const out = [];
  let pendingDivider = false;
  for (const raw of list) {
    if (!raw || raw.hidden) continue;
    if (!raw.label) {
      if (raw.divider) pendingDivider = true;
      continue;
    }
    let item = raw;
    if (raw.submenu) {
      const sub = normalizeItems(raw.submenu);
      if (!sub.length) continue;
      item = { ...raw, submenu: sub };
    }
    const divider = (pendingDivider || Boolean(item.divider)) && out.length > 0;
    out.push(divider === Boolean(item.divider) ? item : { ...item, divider });
    pendingDivider = false;
  }
  return out;
}

/** Index of the next enabled item from `from` moving by `step` (wraps). -1 when none. */
export function nextEnabled(items, from, step) {
  const n = items.length;
  if (!n) return -1;
  for (let k = 1; k <= n; k++) {
    const i = (((from + step * k) % n) + n) % n;
    if (!items[i]?.disabled) return i;
  }
  return -1;
}
export const firstEnabled = (items) => nextEnabled(items, -1, 1);
export const lastEnabled = (items) => nextEnabled(items, 0, -1);

/**
 * Type-ahead: the next enabled item whose label starts with `query`, searching from the
 * item after `current` for a single letter, or from `current` for a longer run.
 */
export function typeaheadMatch(items, query, current) {
  const q = String(query || '').toLowerCase();
  if (!q) return -1;
  const n = items.length;
  const start = q.length === 1 ? current + 1 : Math.max(current, 0);
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    const it = items[i];
    if (it && !it.disabled && String(it.label).toLowerCase().startsWith(q)) return i;
  }
  return -1;
}

/**
 * Shortcut hint for the current platform. 'mod+shift+c' -> '⌘⇧C' on macOS, 'Ctrl+Shift+C'
 * elsewhere. Only shown for shortcuts that actually work; the menu never binds keys itself.
 */
export function formatShortcut(
  spec,
  platform = typeof navigator !== 'undefined' ? navigator.platform || '' : '',
) {
  if (!spec) return '';
  const mac = /mac|iphone|ipad/i.test(platform);
  const MAC = {
    mod: '⌘',
    cmd: '⌘',
    ctrl: '⌃',
    shift: '⇧',
    alt: '⌥',
    option: '⌥',
    enter: '↩',
    backspace: '⌫',
    delete: '⌦',
  };
  const PC = {
    mod: 'Ctrl',
    cmd: 'Ctrl',
    ctrl: 'Ctrl',
    shift: 'Shift',
    alt: 'Alt',
    option: 'Alt',
    enter: 'Enter',
    backspace: 'Backspace',
    delete: 'Del',
  };
  const parts = String(spec)
    .split('+')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean)
    .map(
      (p) =>
        (mac ? MAC[p] : PC[p]) ||
        (p.length === 1 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1)),
    );
  return mac ? parts.join('') : parts.join('+');
}

/**
 * Place a panel of size w x h next to rect r, on `side` with `align`, flipping to the
 * side with more room and clamping inside the viewport. Too tall: it scrolls (maxHeight).
 * Returns { top, left, side, align, maxHeight }.
 */
export function computePlacement({
  rect,
  w,
  h,
  vw,
  vh,
  side = 'bottom',
  align = 'start',
  gap = 0,
  pad = EDGE_PAD,
}) {
  const r = rect;
  const room = {
    bottom: vh - r.bottom - gap - pad,
    top: r.top - gap - pad,
    right: vw - r.right - gap - pad,
    left: r.left - gap - pad,
  };
  const flip = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  let s = side;
  let a = align;
  let top;
  let left;
  let maxHeight = null;
  const vertical = s === 'top' || s === 'bottom';
  if (room[s] < (vertical ? h : w) && room[flip[s]] > room[s]) s = flip[s];
  if (!vertical && room[s] < w) {
    // No room beside it (a narrow screen): under the row, a little indented.
    s = 'bottom';
    top = r.bottom - 2;
    left = Math.min(Math.max(pad, r.left + 16), vw - pad - w);
    maxHeight = Math.max(120, vh - top - pad);
  } else if (s === 'top' || s === 'bottom') {
    const fit = Math.min(h, Math.max(120, room[s]));
    top = s === 'bottom' ? r.bottom + gap : r.top - gap - fit;
    left = a === 'start' ? r.left : r.right - w;
    if (a === 'start' && left + w > vw - pad && r.right - w >= pad) {
      a = 'end';
      left = r.right - w;
    } else if (a === 'end' && left < pad && r.left + w <= vw - pad) {
      a = 'start';
      left = r.left;
    }
    left = Math.min(Math.max(pad, left), vw - pad - w);
    if (h > fit) maxHeight = fit;
  } else {
    left = s === 'right' ? r.right + gap : r.left - gap - w;
    top = a === 'start' ? r.top : r.bottom - h;
    if (top + h > vh - pad) top = Math.max(pad, vh - pad - h);
    if (top < pad) top = pad;
    if (h > vh - 2 * pad) maxHeight = vh - 2 * pad;
  }
  return {
    top: Math.round(Math.max(pad, top)),
    left: Math.round(Math.max(pad, left)),
    side: s,
    align: a,
    maxHeight,
  };
}

/** True when a press that started at (x0, y0) moved too far to count as a long press. */
export const movedTooFar = (x0, y0, x1, y1, slop = SLOP_PX) => Math.hypot(x1 - x0, y1 - y0) > slop;
