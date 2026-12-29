'use client';

/**
 * Page search for dashboard pages (Dec 28 2026): the outlined field over the central column, its
 * Cmd/Ctrl K shortcut, and a grouped result menu. The page owns the query and the results; this
 * owns the keyboard: arrows move, Enter opens, Esc closes.
 *   query / onQuery   the controlled text
 *   groups            [{ title, items: [{ key, lead?, label, extra?, meta?, onSelect }] }]
 *   busy              results are still loading
 *   onSubmit          Enter with no result highlighted: (text) => void
 *   emptyText         what the menu says when nothing matches
 */
import { useEffect, useId, useRef, useState } from 'react';
import s from './kit.module.css';

const MIN_CHARS = 2;

function useIsMac() {
  const [mac, setMac] = useState(true);
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || ''));
  }, []);
  return mac;
}

export function SearchCombo({
  label,
  placeholder,
  query,
  onQuery,
  groups,
  busy = false,
  onSubmit,
  emptyText,
  className = '',
}) {
  const isMac = useIsMac();
  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  /* Scoped to the page that shows the field, and removed with it. */
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => setActive(-1), [query]);

  const shown = groups.filter((g) => g.items.length);
  const items = shown.flatMap((g) => g.items);
  const term = query.trim();
  const showMenu = open && term.length >= MIN_CHARS;
  const optionId = (i) => `${listId}-opt-${i}`;

  const choose = (item) => {
    setOpen(false);
    item?.onSelect();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (e.key === 'Enter' && active < 0 && onSubmit && term) {
      e.preventDefault();
      setOpen(false);
      onSubmit(term);
      return;
    }
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(items[active]);
    }
  };

  let idx = -1;
  return (
    <div className={`${s.search} ${className}`.trim()} ref={wrapRef}>
      <label className={s.searchField}>
        <i className="bi bi-search" aria-hidden="true" />
        <span className={s.srOnly}>{label}</span>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            onQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={showMenu}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          autoComplete="off"
        />
        {query ? null : (
          <kbd className={s.kbd} aria-hidden="true">
            {isMac ? 'Cmd K' : 'Ctrl K'}
          </kbd>
        )}
      </label>
      {query ? (
        <button
          type="button"
          className={s.searchClear}
          aria-label="Clear search"
          onClick={() => {
            onQuery('');
            inputRef.current?.focus();
          }}
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      ) : null}
      {showMenu ? (
        <div className={s.searchMenu} id={listId} role="listbox" aria-label="Search results">
          {items.length ? null : (
            <div className={s.searchEmpty} role="status">
              {busy ? 'Searching…' : emptyText || `No matches for “${term}”.`}
            </div>
          )}
          {shown.map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              <div className={s.searchGroup}>{g.title}</div>
              {g.items.map((item) => {
                idx += 1;
                const i = idx;
                return (
                  <button
                    key={item.key}
                    type="button"
                    id={optionId(i)}
                    role="option"
                    aria-selected={active === i}
                    className={s.searchItem}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(item)}
                  >
                    {item.lead}
                    <span className={s.searchLabel}>{item.label}</span>
                    {item.extra}
                    {item.meta ? <span className={s.searchMeta}>{item.meta}</span> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
