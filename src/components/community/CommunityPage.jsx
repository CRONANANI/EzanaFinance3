'use client';

/**
 * Community page (Dec 27 2026), three columns on the dashboard kit
 * (docs/EZANA_BRANDING_GUIDE.md section 28):
 *   header   the heading, the search over the central column, Messages and
 *            Create Post over the right one
 *   left     Feed / Topics / Research Builds / Members / Events / Saved, then
 *            the member's topics
 *   centre   Feed: the featured Echo article, the filters and sort, then posts.
 *            The other sections show their own panel, without the banner.
 *   right    Community overview, Trending topics, Upcoming events, Recent
 *            research builds, Top contributors
 * Section, filter, sort, topic, saved and a shared post (?post=) live in the
 * URL, so back and forward work. Every card loads and fails on its own, and
 * nothing shows a number it cannot back.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import s from '@/app/(dashboard)/community/community.module.css';
import { useAuth } from '@/components/AuthProvider';
import { ActionButton } from '@/components/ds';
import { cx, k } from '@/components/dashboard/kit';
import { CommunityFeed } from './CommunityFeed';
import { CommunitySearch } from './CommunityHeader';
import { CommunityNav, CreatePostButton, FeaturedBanner, FeedFilterBar } from './CommunityHub';
import {
  OverviewCard,
  TrendingCard,
  EventsCard,
  BuildsCard,
  ContributorsCard,
} from './CommunityRail';
import { PanelHead, TopicsPanel, MembersPanel, EventsPanel } from './CommunityPanels';
import { useStickyColumn } from '@/hooks/useStickyColumn';
import { CreatePostDialog } from './CreatePostDialog';
import { useCommunityResource, sendJson } from './useCommunityResource';
import { normalizeTopic } from '@/lib/community/redesign';
import { normalizeFilter, normalizeSort, normalizeHubTab } from '@/lib/community/v3';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function CommunityPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { user } = useAuth();

  const hub = normalizeHubTab(params.get('tab')) || 'feed';
  const filter = normalizeFilter(params.get('filter'));
  const sort = normalizeSort(params.get('sort'));
  const saved = params.get('view') === 'saved';
  const topic = normalizeTopic(params.get('topic'));
  const pinned = UUID.test(params.get('post') || '') ? params.get('post') : null;

  const me = useCommunityResource('/api/community/me');
  const topicsRes = useCommunityResource('/api/community/topics', { refetchOnFocus: false });
  const topics = useMemo(() => topicsRes.data?.topics || [], [topicsRes.data]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [composer, setComposer] = useState(null); // null | post type key

  /* Partner and admin post types are offered only to those accounts (the
     posts API checks again). */
  const who = useMemo(
    () => ({ partner: Boolean(me.data?.is_partner), admin: Boolean(me.data?.is_admin) }),
    [me.data?.is_partner, me.data?.is_admin],
  );

  /* Whom the member follows, for the Follow action on each post. */
  const [followingIds, setFollowingIds] = useState(null);
  useEffect(() => {
    if (!user?.id) return undefined;
    let alive = true;
    fetch('/api/community/follow?list=following', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { following: [] }))
      .then((d) => alive && setFollowingIds(new Set((d.following || []).map((f) => f.id))))
      .catch(() => alive && setFollowingIds(new Set()));
    return () => {
      alive = false;
    };
  }, [user?.id]);
  const onFollowChange = useCallback((id, on) => {
    setFollowingIds((prev) => {
      const next = new Set(prev || []);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  /* This page's address with some query parameters changed (empty ones dropped). */
  const hrefFor = useCallback(
    (patch) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, v] of Object.entries(patch)) {
        if (v) next.set(key, v);
        else next.delete(key);
      }
      const q = next.toString();
      return q ? `${pathname}?${q}` : pathname;
    },
    [params, pathname],
  );
  /* Sections and topics push history (they are links); filters replace. */
  const setParams = useCallback(
    (patch, { push = false } = {}) =>
      router[push ? 'push' : 'replace'](hrefFor(patch), { scroll: false }),
    [hrefFor, router],
  );
  const onTopic = useCallback(
    (slug) => setParams({ topic: slug, tab: null, view: null, post: null }, { push: true }),
    [setParams],
  );
  const onFilter = useCallback(
    (f) => setParams({ filter: f === 'all' ? null : f, view: null }),
    [setParams],
  );
  const onSort = useCallback(
    (key) => setParams({ sort: key === 'relevant' ? null : key }),
    [setParams],
  );
  const sectionHref = (key) => hrefFor({ tab: key, topic: null, view: null, post: null });

  const onToggleFollowTopic = async (t) => {
    const next = !t.followed;
    const flip = (val) =>
      topicsRes.setData((d) => ({
        ...d,
        topics: (d?.topics || []).map((x) => (x.slug === t.slug ? { ...x, followed: val } : x)),
      }));
    flip(next);
    try {
      if (next) await sendJson('/api/community/topics', { body: { slug: t.slug } });
      else
        await sendJson(`/api/community/topics?slug=${encodeURIComponent(t.slug)}`, {
          method: 'DELETE',
        });
    } catch {
      flip(!next);
    }
  };

  const onPosted = async () => {
    setComposer(null);
    /* A new post leads Recent; send the member there. */
    setParams({ tab: null, sort: 'recent', filter: null, view: null, topic: null });
    setRefreshKey((k) => k + 1);
  };

  const topicLabel = topics.find((t) => t.slug === topic)?.label;
  const feedQuery = useMemo(() => ({ sort, filter }), [sort, filter]);
  const buildsQuery = useMemo(() => ({ sort: 'recent', builds: true }), []);

  const demo = Boolean(me.data?.demo);
  const unread = Boolean(me.data?.has_unread_messages);
  const inFeed = hub === 'feed';
  const current = !inFeed ? hub : saved ? 'saved' : topicLabel ? 'topic' : 'feed';
  const sideRef = useStickyColumn();
  const railRef = useStickyColumn();

  return (
    <div className="ez-canvas">
      <div className={cx(k.page, s.page)}>
        <div className={s.layout}>
          <h1 className={s.heading}>Ezana Community</h1>
          <CommunitySearch
            className={s.search}
            topics={topics}
            onTopic={onTopic}
            onOpenPost={(id) =>
              setParams({ tab: null, view: null, topic: null, post: id }, { push: true })
            }
          />
          <div className={s.headActions}>
            <span className={s.messages}>
              <ActionButton
                iconOnly
                icon="bi-chat-dots"
                href="/community/messages"
                aria-label={unread ? 'Messages, unread messages' : 'Messages'}
              />
              {unread ? <span className={s.dot} aria-hidden="true" /> : null}
            </span>
            <CreatePostButton who={who} onCreate={(t) => setComposer(t)} />
          </div>

          <div className={s.sideCol} ref={sideRef}>
            <CommunityNav
              current={current}
              topic={topic}
              topics={topics}
              loading={topicsRes.loading}
              hrefFor={hrefFor}
            />
          </div>

          <main className={s.main}>
            {inFeed ? (
              <>
                {saved ? (
                  <PanelHead title="Saved" sub="Posts you bookmarked." />
                ) : (
                  <>
                    <FeaturedBanner />
                    <FeedFilterBar
                      filter={filter}
                      onFilter={onFilter}
                      sort={sort}
                      onSort={onSort}
                    />
                  </>
                )}
                {demo && !saved ? (
                  <p className={s.sampleNote}>
                    <span className={s.sampleTag}>Sample content</span>
                    Posts marked Sample are made up for this preview account. Members never see
                    them.
                  </p>
                ) : null}
                {topicLabel ? (
                  <p className={s.cv3TopicNotice}>
                    <i className="bi bi-hash" aria-hidden="true" />
                    Showing <strong>{topicLabel}</strong>
                    <button
                      type="button"
                      className={s.textAct}
                      onClick={() => setParams({ topic: null })}
                    >
                      Clear
                    </button>
                  </p>
                ) : null}
                <CommunityFeed
                  tab={saved ? 'saved' : 'latest'}
                  onTab={(t) => setParams({ view: t === 'saved' ? 'saved' : null })}
                  topic={topic}
                  onTopic={onTopic}
                  topics={topics}
                  refreshKey={refreshKey}
                  myId={me.data?.user_id}
                  pinnedPostId={pinned}
                  onClosePinned={() => setParams({ post: null })}
                  onNewPost={() => setComposer('discussion')}
                  query={saved ? null : feedQuery}
                  followingIds={followingIds}
                  onFollowChange={onFollowChange}
                />
              </>
            ) : null}

            {hub === 'topics' ? (
              <TopicsPanel
                topics={topics}
                loading={topicsRes.loading}
                onOpenTopic={onTopic}
                onToggleFollow={onToggleFollowTopic}
              />
            ) : null}

            {hub === 'builds' ? (
              <>
                <PanelHead
                  title="Research Builds"
                  sub="Sonar research members chose to publish here. A build shows only its public share page; private notes, controls and saved reports are never listed."
                >
                  <ActionButton icon="bi-plus-lg" onClick={() => setComposer('sonar_share')}>
                    Share a build
                  </ActionButton>
                </PanelHead>
                <CommunityFeed
                  tab="latest"
                  onTab={() => {}}
                  topic={null}
                  onTopic={onTopic}
                  topics={topics}
                  refreshKey={refreshKey}
                  myId={me.data?.user_id}
                  onNewPost={() => setComposer('sonar_share')}
                  query={buildsQuery}
                  followingIds={followingIds}
                  onFollowChange={onFollowChange}
                  emptyText="No research builds published yet"
                />
              </>
            ) : null}

            {hub === 'members' ? <MembersPanel /> : null}
            {hub === 'events' ? <EventsPanel /> : null}
          </main>

          <aside className={s.rail} ref={railRef} aria-label="Community highlights">
            <OverviewCard />
            <TrendingCard onTopic={onTopic} demo={demo} />
            <EventsCard viewAllHref={sectionHref('events')} />
            <BuildsCard
              refreshKey={refreshKey}
              viewAllHref={sectionHref('builds')}
              postHref={(id) => hrefFor({ tab: null, view: null, topic: null, post: id })}
            />
            <ContributorsCard />
          </aside>
        </div>

        <CreatePostDialog
          open={Boolean(composer)}
          initialType={composer || 'discussion'}
          onClose={() => setComposer(null)}
          topics={topics}
          defaultTopic={topic}
          who={who}
          onPosted={onPosted}
        />
      </div>
    </div>
  );
}
