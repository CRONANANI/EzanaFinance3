'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/*
 * Reaction Bar (clean style), from affectUI (https://www.affectui.com), ported to JavaScript
 * for this repo (Nov 30 2026). Like, comment, repost and share as a row of quiet chips: tapping
 * an action marks it as yours with a light tint, its icon pops, and the count rolls in digit by
 * digit while the chip glides to its new width. The styles are injected below.
 *
 * Ezana changes, kept small so the component still reads as the original:
 *   - no hairline outlines around the chips (founder, Nov 30 2026); hover and "yours" keep
 *     their tint, keyboard focus keeps its ring;
 *   - `toggles`: the keys that toggle (default all, as in the original). Others are plain
 *     actions: no "yours" state and no count change, they call `onAction(key)` (comment opens
 *     a discussion, share opens the share sheet);
 *   - `expanded`: aria-expanded per key, for an action that opens a panel;
 *   - `reactions` stays in sync when the parent passes new counts (a server reply).
 */

const LABELS = {
  like: ['Like', 'likes'],
  comment: ['Comment', 'comments'],
  repost: ['Repost', 'reposts'],
  share: ['Share', 'shares'],
};
const KEYS = Object.keys(LABELS);

/** 1234 -> "1.2K", like social apps, rounded so 999,950 reads "1M", not "1000K" */
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const exact = new Intl.NumberFormat('en');
const short = (n) =>
  n >= 10_000 && n < 1_000_000 ? compact.format(Math.round(n / 1000) * 1000) : compact.format(n);
/** Counts are whole, never negative: NaN, Infinity and the like count as 0 */
const clean = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

const fromProps = (reactions) =>
  Object.fromEntries(
    KEYS.map((k) => [
      k,
      { count: clean(reactions?.[k]?.count), active: reactions?.[k]?.active === true },
    ]),
  );

/**
 * @param {object} props
 * @param {Partial<Record<'like'|'comment'|'repost'|'share', {count:number, active?:boolean}>>} [props.reactions]
 * @param {(key:string, state:{count:number, active:boolean}) => void} [props.onReact]  a toggle changed
 * @param {(key:string) => void} [props.onAction]  a non-toggle action was pressed
 * @param {string[]} [props.actions]   which actions to show
 * @param {string[]} [props.toggles]   which shown actions toggle (default all)
 * @param {Record<string, boolean>} [props.expanded]
 * @param {Record<string, string>} [props.verbs]  accessible verb per key ("Upvote")
 * @param {string} [props.className]
 */
export function ReactionBar({
  reactions = {},
  onReact,
  onAction,
  actions: actionsProp = ['like', 'comment', 'repost', 'share'],
  toggles,
  expanded,
  verbs,
  className,
}) {
  // Only known actions, each once
  const actions = (Array.isArray(actionsProp) ? actionsProp : []).filter(
    (k, i, all) => k in LABELS && all.indexOf(k) === i,
  );
  const toggleSet = new Set(Array.isArray(toggles) ? toggles : actions);
  const [state, setState] = useState(() => fromProps(reactions));
  const [popped, setPopped] = useState({});

  /* The parent's counts win when they change (a server reply, a refetch). */
  const sig = KEYS.map(
    (k) => `${clean(reactions?.[k]?.count)}:${reactions?.[k]?.active === true}`,
  ).join('|');
  const lastSig = useRef(sig);
  useEffect(() => {
    if (sig === lastSig.current) return;
    lastSig.current = sig;
    setState(fromProps(reactions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const press = (key) => {
    // A new key restarts the pop animation on every tap
    setPopped((p) => ({ ...p, [key]: (p[key] ?? 0) + 1 }));
    if (!toggleSet.has(key)) {
      onAction?.(key);
      return;
    }
    const cur = state[key];
    const next = { active: !cur.active, count: Math.max(0, cur.count + (cur.active ? -1 : 1)) };
    setState((s) => ({ ...s, [key]: next }));
    onReact?.(key, next);
  };

  if (!actions.length) return null;

  return (
    <>
      {/* React 18 escapes quotes in <style> text on the server, which breaks the attribute
          selectors; the CSS is a static string, so it is injected as-is. */}
      <style
        href="ui-reaction-bar-clean"
        precedence="default"
        dangerouslySetInnerHTML={{ __html: css }}
      />
      <div
        className={['ui-rbc', className].filter(Boolean).join(' ')}
        role="group"
        aria-label="Reactions"
      >
        {actions.map((key) => {
          const { count, active } = state[key];
          const [verb0, noun] = LABELS[key];
          const verb = verbs?.[key] || verb0;
          const toggles = toggleSet.has(key);
          return (
            <button
              key={key}
              type="button"
              className="ui-rbc__btn"
              data-kind={key}
              aria-pressed={toggles ? active : undefined}
              aria-expanded={expanded && key in expanded ? Boolean(expanded[key]) : undefined}
              aria-label={`${verb}${count ? `, ${exact.format(count)} ${count === 1 ? noun.slice(0, -1) : noun}` : ''}`}
              title={count >= 1000 ? `${exact.format(count)} ${noun}` : undefined}
              onClick={() => press(key)}
            >
              <span
                className="ui-rbc__icon"
                key={popped[key] ?? 0}
                data-pop={popped[key] ? true : undefined}
              >
                {icons[key]}
              </span>
              <Count value={count} />
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The count glides to its new width; each changed digit rolls in from below */
function Count({ value }) {
  const text = value > 0 ? short(value) : '';
  const outer = useRef(null);
  const inner = useRef(null);
  const first = useRef(true);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    o.style.width = `${i.offsetWidth}px`;
    if (first.current) {
      first.current = false;
      requestAnimationFrame(() => o.setAttribute('data-smooth', ''));
    }
  }, [text]);

  return (
    <span className="ui-rbc__count" ref={outer} aria-hidden="true">
      <span className="ui-rbc__digits" ref={inner}>
        {text.split('').map((d, i) => (
          <span key={`${text.length - i}-${d}`} className="ui-rbc__digit">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

/* ---------- Icons (stroke, rounded) ---------- */

const Svg = ({ children }) => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.65"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const icons = {
  like: (
    <Svg>
      <path
        className="ui-rbc__fill"
        d="M19.46 4c-2.68-1.65-5.02-.99-6.43.07-.57.43-.86.65-1.03.65s-.46-.22-1.03-.65C9.56 3.01 7.22 2.35 4.54 4 1.02 6.15.22 13.27 8.34 19.28 9.89 20.43 10.66 21 12 21s2.11-.57 3.66-1.72C23.78 13.27 22.98 6.15 19.46 4Z"
      />
    </Svg>
  ),
  comment: (
    <Svg>
      <path
        className="ui-rbc__fill"
        d="M12 21.5c5.52 0 10-4.25 10-9.5S17.52 2.5 12 2.5 2 6.75 2 12c0 1.36.3 2.65.84 3.82.15.31.2.66.1 1l-.6 2.23a1.08 1.08 0 0 0 1.6 1.59l2.22-.6c.34-.09.69-.04 1 .1 1.17.55 2.46.86 4.84.86Z"
      />
    </Svg>
  ),
  repost: (
    <Svg>
      <path d="M16.5 3.5 19 6l-2.5 2.5" />
      <path d="M19 6H8a4 4 0 0 0-4 4v1" />
      <path d="M7.5 20.5 5 18l2.5-2.5" />
      <path d="M5 18h11a4 4 0 0 0 4-4v-1" />
    </Svg>
  ),
  share: (
    <Svg>
      <path d="M21 3 10.5 13.5" />
      <path d="M21 3 14.6 20.6a.5.5 0 0 1-.93.05L10.5 13.5 3.35 10.33a.5.5 0 0 1 .05-.93Z" />
    </Svg>
  ),
};

/* ---------- Styles ---------- */

const css = /* css */ `
.ui-rbc {
  --ui-rbc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));
  --ui-rbc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));
  --ui-rbc-icon: var(--aui-muted, rgba(0, 0, 0, 0.447));
  --ui-rbc-wash: var(--aui-subtle, rgba(0, 0, 0, 0.03));
  --ui-rbc-accent: rgba(0, 96, 226, 0.765);
  --ui-rbc-mine: rgba(0, 96, 226, 0.05);
  --ui-rbc-focus: var(--aui-focus, rgba(0, 96, 226, 0.7));
  --ui-rbc-ease: cubic-bezier(0.85, 0, 0.15, 1);
  --ui-rbc-h: 28px;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  max-width: 100%;
  font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--ui-rbc-text);
  -webkit-font-smoothing: antialiased;
}
.ui-rbc *, .ui-rbc *::before, .ui-rbc *::after { box-sizing: border-box; }
:where(.ui-rbc) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
:where(.ui-rbc) svg { display: block; flex: none; }

/* A chip, radius 6, no outline. Without a count it is a square-ish icon chip */
.ui-rbc__btn {
  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  height: var(--ui-rbc-h);
  padding: 0 8px;
  border: 0;
  border-radius: calc(var(--aui-radius-sm, 5px) + 1px);
  box-shadow: none;
  color: var(--ui-rbc-text);
  transition: background-color 90ms ease, color 160ms ease;
  -webkit-tap-highlight-color: transparent;
}
.ui-rbc__btn:focus { outline: none; }
.ui-rbc__btn:focus-visible { outline: 2px solid var(--ui-rbc-focus); outline-offset: 2px; }
@media (hover: hover) {
  .ui-rbc__btn:hover { background-color: var(--ui-rbc-wash); color: var(--ui-rbc-ink); }
  .ui-rbc__btn:hover .ui-rbc__icon { color: var(--ui-rbc-ink); }
}
/* Your own reaction: a minimal tint, no outline */
.ui-rbc__btn[aria-pressed="true"],
.ui-rbc__btn[aria-pressed="true"]:hover {
  background-color: var(--ui-rbc-mine);
  color: var(--ui-rbc-accent);
}

.ui-rbc__icon { display: grid; place-items: center; flex: none; width: 16px; height: 16px; color: var(--ui-rbc-icon); transition: color 160ms ease; }
.ui-rbc__fill { fill: transparent; transition: fill 160ms ease; }
.ui-rbc__btn[aria-pressed="true"] .ui-rbc__icon { color: var(--ui-rbc-accent); }
.ui-rbc__btn[aria-pressed="true"] .ui-rbc__fill { fill: currentColor; }
/* Press pop: shrinks, springs past full size, settles */
.ui-rbc__icon[data-pop] { animation: ui-rbc-pop 320ms cubic-bezier(0.65, 0, 0.35, 1); }

/* Count: the width glides, digits roll */
.ui-rbc__count {
  display: inline-block;
  overflow: hidden;
  width: 0;
  height: 20px;
}
.ui-rbc__count[data-smooth] { transition: width 400ms var(--ui-rbc-ease); }
.ui-rbc__digits {
  display: inline-flex;
  padding: 0 2px 0 6px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ui-rbc__digits:empty { padding: 0; }
.ui-rbc__digit { display: inline-block; animation: ui-rbc-roll 400ms var(--ui-rbc-ease) both; }

@keyframes ui-rbc-pop {
  0% { transform: scale(1); }
  35% { transform: scale(0.75); }
  70% { transform: scale(1.12); }
  100% { transform: scale(1); }
}
@keyframes ui-rbc-roll {
  from { opacity: 0; transform: translateY(70%); }
}

/* Touch screens: taller chips */
@media (hover: none) and (pointer: coarse) {
  .ui-rbc { --ui-rbc-h: 36px; gap: 6px; }
  .ui-rbc__btn { padding: 0 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .ui-rbc__icon[data-pop], .ui-rbc__digit { animation: none; }
  .ui-rbc__count[data-smooth] { transition: none; }
}

/* Dark mode: follows a .dark class or data-theme="dark" on any ancestor, e.g. <html> */
:where(.dark, [data-theme="dark"]) .ui-rbc {
  --ui-rbc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));
  --ui-rbc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));
  --ui-rbc-icon: var(--aui-muted, rgba(255, 255, 255, 0.46));
  --ui-rbc-wash: var(--aui-subtle, rgba(255, 255, 255, 0.04));
  --ui-rbc-accent: var(--aui-blue, #4fb0fe);
  --ui-rbc-mine: rgba(77, 141, 255, 0.14);
  --ui-rbc-focus: var(--aui-focus, rgba(77, 141, 255, 0.8));
}
`;

export default ReactionBar;
