'use client';

/**
 * Community search (Dec 27 2026): the outlined field over the central column, with a Cmd/Ctrl K
 * shortcut. Debounced (250ms) against /api/community/search/all: people and posts, five each.
 * Topics are matched against the topic list the page already holds. Arrow keys move, Enter
 * opens, Esc closes.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import s from '@/app/(dashboard)/community/community.module.css';
import { Avatar, TopicMark, VerifiedBadge } from './primitives';
import { relativeTime } from '@/lib/community/redesign';

function useIsMac() {
  const [mac, setMac] = useState(true);
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || ''));
  }, []);
  return mac;
}

export function CommunitySearch({ onOpenPost, topics = [], onTopic }) {
  const router = useRouter();
  const isMac = useIsMac();
  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const listId = useId();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState({ people: [], posts: [] });
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(-1);

  /* Cmd/Ctrl K focuses the search; scoped to this page and removed on unmount. */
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
    const term = q.trim();
    if (term.length < 2) {
      setResults({ people: [], posts: [] });
      setBusy(false);
      return undefined;
    }
    setBusy(true);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/community/search/all?q=${encodeURIComponent(term)}`, {
          credentials: 'include',
          signal: ctrl.signal,
        });
        const d = await res.json().catch(() => ({}));
        setResults({ people: d.people || [], posts: d.posts || [] });
        setActive(-1);
      } catch {
        /* aborted or offline: keep the last results */
      } finally {
        setBusy(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const topicHits = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return topics
      .map((t, index) => ({ ...t, index }))
      .filter((t) => t.label.toLowerCase().includes(term))
      .slice(0, 5);
  }, [q, topics]);

  const items = useMemo(
    () => [
      ...topicHits.map((t) => ({ kind: 'topic', key: `t-${t.slug}`, p: t })),
      ...results.people.map((p) => ({ kind: 'person', key: `u-${p.id}`, p })),
      ...results.posts.map((p) => ({ kind: 'post', key: `p-${p.id}`, p })),
    ],
    [results, topicHits],
  );

  const choose = (item) => {
    setOpen(false);
    if (!item) return;
    if (item.kind === 'person') {
      router.push(
        item.p.username
          ? `/profile/${encodeURIComponent(item.p.username)}`
          : `/community/profile/${item.p.id}`,
      );
    } else if (item.kind === 'topic') {
      setQ('');
      onTopic?.(item.p.slug);
    } else {
      onOpenPost?.(item.p.id);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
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

  const showMenu = open && q.trim().length >= 2;
  const optionId = (i) => `${listId}-opt-${i}`;
  let idx = -1;

  return (
    <div className={s.search} ref={wrapRef}>
      <label className={s.searchField}>
        <i className="bi bi-search" aria-hidden="true" />
        <span className={s.srOnly}>Search the community</span>
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search for people, posts or topics"
          role="combobox"
          aria-expanded={showMenu}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          autoComplete="off"
        />
        {q ? null : (
          <kbd className={s.kbd} aria-hidden="true">
            {isMac ? 'Cmd K' : 'Ctrl K'}
          </kbd>
        )}
      </label>
      {q ? (
        <button
          type="button"
          className={s.searchClear}
          aria-label="Clear search"
          onClick={() => {
            setQ('');
            inputRef.current?.focus();
          }}
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      ) : null}
      {showMenu ? (
        <div className={s.searchMenu} id={listId} role="listbox" aria-label="Search results">
          {busy && !items.length ? <div className={s.searchEmpty}>Searching…</div> : null}
          {!busy && !items.length ? (
            <div className={s.searchEmpty}>No matches for “{q.trim()}”.</div>
          ) : null}
          {topicHits.length ? <div className={s.searchGroup}>Topics</div> : null}
          {topicHits.map((t) => {
            idx += 1;
            const i = idx;
            return (
              <button
                key={t.slug}
                type="button"
                id={optionId(i)}
                role="option"
                aria-selected={active === i}
                className={s.searchItem}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(items[i])}
              >
                <TopicMark index={t.index} />
                <span className={s.ellipsis}>{t.label}</span>
              </button>
            );
          })}
          {results.people.length ? <div className={s.searchGroup}>People</div> : null}
          {results.people.map((p) => {
            idx += 1;
            const i = idx;
            return (
              <button
                key={p.id}
                type="button"
                id={optionId(i)}
                role="option"
                aria-selected={active === i}
                className={s.searchItem}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(items[i])}
              >
                <Avatar src={p.avatar_url} name={p.name} size={28} />
                <span className={s.ellipsis}>{p.name}</span>
                {p.is_partner ? <VerifiedBadge /> : null}
                {p.username ? <span className={s.searchItemMeta}>@{p.username}</span> : null}
              </button>
            );
          })}
          {results.posts.length ? <div className={s.searchGroup}>Posts</div> : null}
          {results.posts.map((p) => {
            idx += 1;
            const i = idx;
            return (
              <button
                key={p.id}
                type="button"
                id={optionId(i)}
                role="option"
                aria-selected={active === i}
                className={s.searchItem}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(items[i])}
              >
                <i className="bi bi-chat" aria-hidden="true" />
                <span className={s.ellipsis}>{p.title}</span>
                <span className={s.searchItemMeta}>
                  {p.author} · {relativeTime(p.created_at)}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
