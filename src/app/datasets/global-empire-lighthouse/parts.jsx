'use client';

/** Shared pieces of the Global Empire Lighthouse page: flat section, text
 *  tabs, flags, score bars, the country picker and the pager. */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CountryFlag } from '@/components/sonar/CountryFlag';

export const NA = 'N/A';
export const f1 = (v) => (v == null || !Number.isFinite(v) ? NA : v.toFixed(1));
export const signed = (v, d = 1) => {
  if (v == null || !Number.isFinite(v)) return NA;
  const s = Number(v.toFixed(d));
  return `${s > 0 ? '+' : ''}${s.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};
export const compact = (v) =>
  v == null || !Number.isFinite(v)
    ? NA
    : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
/** A raw indicator value with its unit. */
export function fmtRaw(v, unit) {
  if (v == null || !Number.isFinite(v)) return NA;
  if (unit === 'US$') return `$${compact(v)}`;
  const n = Math.abs(v) >= 1000 ? compact(v) : v.toFixed(Math.abs(v) < 10 ? 2 : 1);
  return unit === '%'
    ? `${n}%`
    : unit
      ? `${n} ${unit.replace(/^\//, 'per ').replace('per M', 'per million')}`
      : n;
}

export function Section({ id, title, sub, info, actions, children, className = '', sectionRef }) {
  const hid = useId();
  return (
    <section
      id={id}
      ref={sectionRef}
      className={`gel-card ${className}`.trim()}
      aria-labelledby={hid}
    >
      <header className="gel-head">
        <div className="gel-head-text">
          <h2 className="gel-title" id={hid}>
            {title}
            {info ? <Info text={info} /> : null}
          </h2>
          {sub ? <p className="gel-sub">{sub}</p> : null}
        </div>
        {actions ? <div className="gel-actions">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

/** An info control that works on hover, focus and tap. */
export function Info({ text }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className="gel-info"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="gel-info-btn"
        data-native-button
        aria-label="How this is measured"
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        <i className="bi bi-info-circle" aria-hidden="true" />
      </button>
      {open ? (
        <span role="tooltip" id={id} className="gel-tip">
          {text}
        </span>
      ) : null}
    </span>
  );
}

/** Text-only choices (branding guide 6.2): selected is emerald, the rest grey. */
export function Tabs({ label, options, value, onChange }) {
  return (
    <div className="gel-tabs" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          data-native-button
          className={`gel-tab${o.value === value ? ' is-on' : ''}`}
          aria-pressed={o.value === value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.icon ? <i className={`bi ${o.icon}`} aria-hidden="true" /> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Flag({ iso2 }) {
  return (
    <span className="gel-flag" aria-hidden="true">
      <CountryFlag iso2={iso2} width={20} />
    </span>
  );
}

/** A 0 to 100 score bar on a fixed axis. */
export function Bar({ value, tone = 'base' }) {
  return (
    <span className="gel-bar" aria-hidden="true">
      {value != null ? (
        <span
          className={`gel-bar-fill is-${tone}`}
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      ) : null}
    </span>
  );
}

export function Empty({ children }) {
  return <p className="gel-empty">{children}</p>;
}

export function Pager({ page, pages, total, size, noun, onPage }) {
  if (total === 0) return null;
  const from = page * size + 1;
  const to = Math.min(total, from + size - 1);
  return (
    <div className="gel-pager">
      <span>
        Showing <b className="gel-mono">{from}</b> to <b className="gel-mono">{to}</b> of{' '}
        <b className="gel-mono">{total}</b> {noun}
      </span>
      {pages > 1 ? (
        <span className="gel-pager-btns">
          <button
            type="button"
            data-native-button
            className="gel-tab"
            disabled={page === 0}
            onClick={() => onPage(page - 1)}
          >
            <i className="bi bi-chevron-left" aria-hidden="true" /> Previous
          </button>
          <span className="gel-mono" aria-live="polite">
            {page + 1} / {pages}
          </span>
          <button
            type="button"
            data-native-button
            className="gel-tab"
            disabled={page >= pages - 1}
            onClick={() => onPage(page + 1)}
          >
            Next <i className="bi bi-chevron-right" aria-hidden="true" />
          </button>
        </span>
      ) : null}
    </div>
  );
}

/** Slice helper that snaps back to page one when the list changes. */
export function usePage(list, size, key) {
  const [state, setState] = useState({ key, page: 0 });
  const pages = Math.max(1, Math.ceil(list.length / size));
  const page = state.key === key ? Math.min(state.page, pages - 1) : 0;
  return {
    page,
    pages,
    rows: list.slice(page * size, page * size + size),
    setPage: (p) => setState({ key, page: p }),
  };
}

const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Rank matches: exact code or name, then prefix, then anywhere. */
export function searchCountries(model, text, limit = 8) {
  const q = norm(text);
  if (!q) return [];
  const out = [];
  for (const c of model.countries) {
    const meta = model.metaByCode.get(c.iso);
    const names = [c.name, ...(meta?.altNames || [])].map(norm);
    const codes = [c.iso, meta?.iso2].filter(Boolean).map((x) => x.toLowerCase());
    const s =
      codes.includes(q) || names.includes(q)
        ? 0
        : norm(c.name).startsWith(q)
          ? 1
          : names.some((n) => n.startsWith(q))
            ? 2
            : names.some((n) => n.includes(q))
              ? 3
              : -1;
    if (s >= 0) out.push({ ...c, iso2: meta?.iso2, s });
  }
  return out.sort((a, b) => a.s - b.s || a.name.localeCompare(b.name)).slice(0, limit);
}

/** Searchable country picker (combobox with a listbox). `value` shows the
 *  chosen country; without one it is a plain search field. */
export function CountryPicker({
  model,
  value = null,
  onPick,
  label,
  placeholder = 'Search countries',
  onlyScored = false,
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const root = useRef(null);
  const id = useId();
  const chosen = value ? model.nameByCode.get(value) || value : '';
  const hits = useMemo(() => {
    const list = searchCountries(model, text, 40);
    return (onlyScored ? list.filter((c) => c.scored) : list).slice(0, 8);
  }, [model, text, onlyScored]);
  useEffect(() => setAt(0), [text]);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => !root.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]);
  const pick = (iso) => {
    onPick(iso);
    setText('');
    setOpen(false);
  };
  const showList = open && text.trim() !== '';
  return (
    <div className="gel-pick" ref={root}>
      {value ? (
        <Flag iso2={model.metaByCode.get(value)?.iso2} />
      ) : (
        <i className="bi bi-search" aria-hidden="true" />
      )}
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={showList}
        aria-controls={`${id}-l`}
        aria-autocomplete="list"
        aria-activedescendant={showList && hits[at] ? `${id}-${hits[at].iso}` : undefined}
        autoComplete="off"
        spellCheck={false}
        data-search-caret
        placeholder={value && open ? 'Type a country' : placeholder}
        value={open || !value ? text : chosen}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && hits.length) {
            e.preventDefault();
            setAt((i) => (i + 1) % hits.length);
          } else if (e.key === 'ArrowUp' && hits.length) {
            e.preventDefault();
            setAt((i) => (i - 1 + hits.length) % hits.length);
          } else if (e.key === 'Enter' && hits[at]) {
            e.preventDefault();
            pick(hits[at].iso);
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setText('');
            setOpen(false);
          }
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {showList ? (
        <ul className="gel-pick-list" role="listbox" id={`${id}-l`} aria-label={label}>
          {hits.length ? (
            hits.map((c, i) => (
              <li
                key={c.iso}
                id={`${id}-${c.iso}`}
                role="option"
                aria-selected={i === at}
                className={i === at ? 'is-at' : ''}
                onPointerDown={(e) => {
                  e.preventDefault();
                  pick(c.iso);
                }}
                onMouseEnter={() => setAt(i)}
              >
                <Flag iso2={c.iso2} />
                <span>{c.name}</span>
                <span className="gel-mono gel-faint">{c.scored ? c.iso : 'No scores'}</span>
              </li>
            ))
          ) : (
            <li className="gel-pick-none" role="option" aria-selected="false" aria-disabled="true">
              No country matches that
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
