'use client';

/**
 * Community page chrome (Dec 27 2026):
 *   CommunityNav       the left column: Feed, Topics, Research Builds, Members, Events, Saved,
 *                      then the member's followed topics (or the topic list to browse)
 *   CreatePostButton   the page's one primary action, with a post-type menu
 *   FeaturedBanner     the editorially featured Echo article(s): is_featured on echo_articles,
 *                      set by editors. Dots only when more than one is featured.
 *   FeedFilterBar      the post filters and the sort menu
 */
import { EchoImage } from '@/components/echo/EchoImage';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import s from '@/app/(dashboard)/community/community.module.css';
import { ActionButton } from '@/components/ds';
import { Segmented, Skeleton, cx, k } from '@/components/dashboard/kit';
import { groupNumber } from '@/lib/community/redesign';
import { TopicMark } from './primitives';
import { useCommunityResource } from './useCommunityResource';
import { HUB_TABS, FEED_FILTERS, FEED_SORTS, COMPOSER_TYPES, canUseType } from '@/lib/community/v3';

const MAX_TOPICS = 7;

/**
 * The page's own navigation: sections, then topics. Every item is a real link, so a section can
 * be opened in a new tab, shared, and reached with back and forward.
 *   current   the section key, 'saved', or 'topic'
 *   hrefFor   (patch) => address with those query parameters changed
 */
export function CommunityNav({ current, topic, topics, loading, hrefFor }) {
  const numbered = topics.map((t, index) => ({ ...t, index }));
  const followed = numbered.filter((t) => t.followed);
  const mine = followed.length > 0;
  const list = (mine ? followed : numbered).slice(0, MAX_TOPICS);
  const clear = { topic: null, post: null, view: null };
  const items = [
    ...HUB_TABS.map((t) => ({
      ...t,
      href: hrefFor({ ...clear, tab: t.key === 'feed' ? null : t.key }),
    })),
    {
      key: 'saved',
      label: 'Saved',
      icon: 'bi-bookmark',
      href: hrefFor({ ...clear, tab: null, view: 'saved' }),
    },
  ];
  return (
    <div className={s.side}>
      <nav aria-label="Community">
        <ul className={s.navList}>
          {items.map((t) => (
            <li key={t.key}>
              <Link
                href={t.href}
                scroll={false}
                className={s.navItem}
                aria-current={current === t.key ? 'page' : undefined}
              >
                <i className={`bi ${t.icon}`} aria-hidden="true" />
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {loading || list.length ? (
        <nav className={s.navTopics} aria-label={mine ? 'My topics' : 'Browse topics'}>
          <p className={k.eyebrow}>{mine ? 'My topics' : 'Browse topics'}</p>
          {loading ? (
            <Skeleton rows={5} height={16} gap={16} />
          ) : (
            <ul className={s.navList}>
              {list.map((t) => (
                <li key={t.slug}>
                  <Link
                    href={hrefFor({ ...clear, tab: null, topic: t.slug })}
                    scroll={false}
                    className={s.navTopic}
                    aria-current={current === 'topic' && topic === t.slug ? 'page' : undefined}
                  >
                    <TopicMark index={t.index} />
                    <span>{t.label}</span>
                    {t.recent_posts ? (
                      <span
                        className={s.navCount}
                        title={`${groupNumber(t.recent_posts)} posts in 30 days`}
                      >
                        {groupNumber(t.recent_posts)}
                        <span className={s.srOnly}> posts in 30 days</span>
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href={hrefFor({ ...clear, tab: 'topics' })} scroll={false} className={s.navMore}>
            <i className={`bi ${mine ? 'bi-gear' : 'bi-hash'}`} aria-hidden="true" />
            {mine ? 'Manage topics' : 'Browse all topics'}
          </Link>
        </nav>
      ) : null}
    </div>
  );
}

function useDismiss(open, setOpen, wrapRef) {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen, wrapRef]);
}

export function CreatePostButton({ onCreate, who = {} }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const menuId = useId();
  useDismiss(open, setOpen, wrap);
  const types = COMPOSER_TYPES.filter((t) => canUseType(t.key, who));
  return (
    <div className={s.cv3Create} ref={wrap}>
      <ActionButton
        variant="primary"
        icon="bi-plus-lg"
        className={s.createMain}
        onClick={() => onCreate('discussion')}
      >
        Create Post
      </ActionButton>
      <ActionButton
        variant="primary"
        iconOnly
        icon="bi-chevron-down"
        className={s.createMore}
        aria-label="Choose a post type"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      />
      {open ? (
        <ul className={s.cv3Menu} role="menu" id={menuId}>
          {types.map((t) => (
            <li key={t.key} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onCreate(t.key);
                }}
              >
                <i className={`bi ${t.icon}`} aria-hidden="true" />
                {t.label}
              </button>
            </li>
          ))}
          <li role="none">
            <button type="button" role="menuitem" disabled aria-disabled="true">
              <i className="bi bi-cpu" aria-hidden="true" />
              Quant Lab Strategy Share
              <span className={s.cv3Soon}>Not yet</span>
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}

export function FeaturedBanner() {
  const { data, loading } = useCommunityResource('/api/community/featured', {
    refetchOnFocus: false,
  });
  const items = data?.items || [];
  const [i, setI] = useState(0);
  if (loading) return <div className={cx(s.cv3Featured, k.skel)} aria-hidden="true" />;
  if (!items.length) return null;
  const item = items[Math.min(i, items.length - 1)];
  return (
    <section className={s.cv3Featured} aria-roledescription="Featured" aria-label="Featured">
      <div className={s.cv3FeaturedText}>
        <p className={s.cv3FeaturedLabel}>
          <i className="bi bi-broadcast" aria-hidden="true" />
          Ezana Echo
          {item.read_minutes ? (
            <span className={s.cv3FeaturedMeta}>{item.read_minutes} min read</span>
          ) : null}
        </p>
        <h2 className={s.cv3FeaturedTitle}>
          <Link href={item.url}>{item.title}</Link>
        </h2>
        {item.excerpt ? <p className={s.cv3FeaturedExcerpt}>{item.excerpt}</p> : null}
        <div className={s.cv3FeaturedFoot}>
          <Link href={item.url} className={k.link}>
            Read Analysis
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
          {items.length > 1 ? (
            <div className={s.cv3Dots} role="group" aria-label="Featured articles">
              {items.map((it, j) => (
                <button
                  key={it.slug}
                  type="button"
                  aria-label={`Show featured article ${j + 1} of ${items.length}`}
                  aria-current={j === i ? 'true' : undefined}
                  onClick={() => setI(j)}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
      {item.image ? (
        <div className={s.cv3FeaturedMedia}>
          <EchoImage
            placement="community-hero"
            src={item.image}
            alt={item.image_alt || ''}
            position={item.image_position}
          />
        </div>
      ) : null}
    </section>
  );
}

const FILTER_OPTIONS = FEED_FILTERS.map((f) => ({ value: f.key, label: f.label }));

export function FeedFilterBar({ filter, onFilter, sort, onSort }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const menuId = useId();
  useDismiss(open, setOpen, wrap);
  const current = FEED_SORTS.find((x) => x.key === sort) || FEED_SORTS[0];
  return (
    <div className={s.filters}>
      <div className={s.filterStrip}>
        <Segmented
          words
          large
          label="Filter posts"
          options={FILTER_OPTIONS}
          value={filter}
          onChange={onFilter}
        />
      </div>
      <div className={s.cv3Sort} ref={wrap}>
        <button
          type="button"
          className={s.sortToggle}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={s.muted}>Sort:</span> {current.label}
          <i className="bi bi-chevron-down" aria-hidden="true" />
        </button>
        {open ? (
          <ul className={s.cv3Menu} role="listbox" id={menuId} aria-label="Sort posts">
            {FEED_SORTS.map((o) => (
              <li key={o.key} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={o.key === current.key}
                  onClick={() => {
                    setOpen(false);
                    onSort(o.key);
                  }}
                >
                  {o.label}
                  {o.key === current.key ? <i className="bi bi-check2" aria-hidden="true" /> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
