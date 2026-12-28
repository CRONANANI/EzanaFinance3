'use client';

/**
 * Dashboard kit (Dec 27 2026): the shared pieces every redesigned dashboard page is built from
 * (docs/EZANA_BRANDING_GUIDE.md section 28). `k` is the kit's class map, for page layouts.
 */
import { useEffect, useId, useRef, useState } from 'react';
import s from './kit.module.css';
import { ActionButton } from '@/components/ds';
import { tone as toneOf } from '@/lib/dashboard/derive';

export { s as k };
export { SearchCombo } from './SearchCombo';

export const cx = (...c) => c.filter(Boolean).join(' ');

/** A number coloured by its sign. The sign is always in the text too. */
export function Signed({ value, children, className }) {
  const t = toneOf(value);
  return <span className={cx(s.num, s[t], className)}>{children}</span>;
}

/** Info icon with a tooltip on hover, focus or tap. */
export function InfoTip({ label, text }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <span className={s.infoWrap} ref={ref}>
      <button
        type="button"
        className={s.info}
        aria-label={`About ${label}`}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
      >
        <i className="bi bi-info-circle" aria-hidden="true" />
      </button>
      {open ? (
        <span className={s.tip} role="tooltip" id={id}>
          {text}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Text-only options: emerald when selected. An option is a string, or
 * { value, label, icon }. `words` sets sans labels instead of range codes; `large` matches the
 * height of the action buttons beside it.
 */
export function Segmented({ options, value, onChange, label, words, large, tabs }) {
  /* `tabs` is an id prefix: the row becomes a tablist for panels named `${tabs}-panel-${value}`,
     with arrow keys, Home and End. */
  const onKeyDown = (e) => {
    const list = [...e.currentTarget.querySelectorAll('[role="tab"]')];
    const i = list.indexOf(document.activeElement);
    const to = {
      ArrowRight: (i + 1) % list.length,
      ArrowLeft: (i - 1 + list.length) % list.length,
      Home: 0,
      End: list.length - 1,
    }[e.key];
    if (i < 0 || to === undefined) return;
    e.preventDefault();
    list[to].focus();
    list[to].click();
  };
  return (
    <div
      className={cx(s.seg, words && s.segWords, large && s.segLarge)}
      role={tabs ? 'tablist' : 'group'}
      aria-label={label}
      onKeyDown={tabs ? onKeyDown : undefined}
    >
      {options.map((opt) => {
        const o = typeof opt === 'string' ? { value: opt, label: opt } : opt;
        const on = value === o.value;
        const state = tabs
          ? {
              role: 'tab',
              id: `${tabs}-tab-${o.value}`,
              'aria-selected': on,
              'aria-controls': `${tabs}-panel-${o.value}`,
              tabIndex: on ? 0 : -1,
            }
          : { 'aria-pressed': on };
        return (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} {...state}>
            {o.icon ? <i className={`bi ${o.icon}`} aria-hidden="true" /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Badge({ badge }) {
  if (!badge) return null;
  return <span className={cx(s.badge, s[`badge_${badge.tone}`])}>{badge.label}</span>;
}

/** A card. `title` renders as an h2; `tools` sit on the right of the header. */
export function Card({ title, titleExtra, tools, className, children, ...rest }) {
  return (
    <section className={cx(s.card, className)} {...rest}>
      {title ? (
        <div className={s.cardHead}>
          <h2 className={s.cardTitle}>
            {title}
            {titleExtra}
          </h2>
          {tools ? <div className={s.headTools}>{tools}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Skeleton rows that hold the card's height while data loads. */
export function Skeleton({ rows = 5, height = 18, gap = 12 }) {
  return (
    <div aria-busy="true" aria-label="Loading" style={{ display: 'grid', gap }}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={s.skel} style={{ height }} />
      ))}
    </div>
  );
}

export function ErrorState({ message = "Couldn't load this section.", onRetry }) {
  return (
    <div className={s.state} role="alert">
      <i className="bi bi-exclamation-circle" aria-hidden="true" />
      <span>{message}</span>
      {onRetry ? (
        <ActionButton size="sm" icon="bi-arrow-clockwise" onClick={onRetry}>
          Retry
        </ActionButton>
      ) : null}
    </div>
  );
}

export function EmptyState({ icon = 'bi-inbox', message, action }) {
  return (
    <div className={s.state}>
      <i className={`bi ${icon}`} aria-hidden="true" />
      <span>{message}</span>
      {action}
    </div>
  );
}

/** Page buttons under a table. `label` names the list for screen readers. */
export function Pager({ page, count, onPage, label = 'Pages' }) {
  if (count < 2) return null;
  const start = Math.max(0, Math.min(page - 2, count - 5));
  const pages = Array.from({ length: Math.min(5, count) }, (_, i) => start + i);
  return (
    <nav className={s.pager} aria-label={label}>
      <button
        type="button"
        aria-label="Previous page"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        <i className="bi bi-chevron-left" aria-hidden="true" />
      </button>
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          aria-label={`Page ${p + 1}`}
          aria-current={p === page ? 'page' : undefined}
          onClick={() => onPage(p)}
        >
          {p + 1}
        </button>
      ))}
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= count - 1}
        onClick={() => onPage(page + 1)}
      >
        <i className="bi bi-chevron-right" aria-hidden="true" />
      </button>
    </nav>
  );
}
