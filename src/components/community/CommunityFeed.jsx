'use client';

/**
 * The Community feed: the post list with infinite scroll plus a Load more button. Filter, sort,
 * topic and the Saved view live in the URL (handled by the page).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import s from '@/app/(dashboard)/community/community.module.css';
import { FeedPostCard } from './FeedPostCard';
import { DiscussionThread } from './DiscussionThread';
import { useCommunityResource } from './useCommunityResource';
import { Avatar } from './primitives';
import { FEED_PAGE } from '@/lib/community/redesign';

/* v3 (Nov 23 2026): `query` = { sort, filter, builds } switches the feed API
   to community_feed_v3; the Saved view still uses tab=saved. */
function feedUrl(tab, topic, cursor, query) {
  const p = new URLSearchParams({ limit: String(FEED_PAGE) });
  if (query && tab !== 'saved') {
    p.set('sort', query.sort || 'relevant');
    if (query.filter && query.filter !== 'all') p.set('filter', query.filter);
    if (query.builds) p.set('builds', '1');
  } else {
    p.set('tab', tab);
  }
  if (topic) p.set('topic', topic);
  if (cursor?.before) p.set('before', cursor.before);
  if (cursor?.offset) p.set('offset', String(cursor.offset));
  return `/api/community/feed?${p}`;
}

function PostSkeleton() {
  return (
    <div className={s.post} aria-hidden="true">
      <div className={s.skel} style={{ width: 40, height: 40, borderRadius: 999 }} />
      <div className={s.postBody}>
        <div className={s.skel} style={{ height: 14, width: '28%' }} />
        <div className={s.skel} style={{ height: 18, width: '72%', marginTop: 20 }} />
        <div className={s.skel} style={{ height: 12, marginTop: 12 }} />
        <div className={s.skel} style={{ height: 12, width: '86%', marginTop: 8 }} />
      </div>
    </div>
  );
}

/** A post opened from a shared link (?post=<id>), with its discussion open. */
function PinnedDiscussion({ postId, onClose }) {
  const { data, error, loading } = useCommunityResource(
    `/api/community/thread?post=${encodeURIComponent(postId)}`,
    { refetchOnFocus: false },
  );
  if (loading) return <PostSkeleton />;
  if (error || !data?.post) {
    return (
      <div className={s.post}>
        <div className={s.postBody}>
          <p className={s.empty}>That discussion isn&apos;t available.</p>
          <button type="button" className={s.textAct} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    );
  }
  return (
    <article className={s.post} aria-label="Shared discussion">
      <Avatar src={data.post.author?.avatar_url} name={data.post.author?.name} size={40} />
      <div className={s.postBody}>
        <div className={s.postMeta}>
          <span className={s.author}>{data.post.author?.name || 'Member'}</span>
          <div className={s.postTools}>
            <button
              type="button"
              className={s.iconAct}
              aria-label="Close discussion"
              onClick={onClose}
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </div>
        </div>
        <h3 className={s.postTitle}>{data.post.title}</h3>
        <DiscussionThread postId={postId} />
      </div>
    </article>
  );
}

export function CommunityFeed({
  tab,
  onTab,
  topic,
  onTopic,
  topics,
  refreshKey,
  myId,
  pinnedPostId,
  onClosePinned,
  onNewPost,
  query = null,
  followingIds,
  onFollowChange,
  emptyText = '',
}) {
  const [posts, setPosts] = useState([]);
  const [next, setNext] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [more, setMore] = useState(false);
  const seq = useRef(0);
  const sentinel = useRef(null);

  const load = useCallback(
    async (cursor) => {
      const id = cursor ? seq.current : ++seq.current;
      if (cursor) setMore(true);
      else setStatus('loading');
      try {
        const res = await fetch(feedUrl(tab, topic, cursor, query), { credentials: 'include' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error);
        if (id !== seq.current) return;
        setPosts((prev) => {
          if (!cursor) return body.posts || [];
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...(body.posts || []).filter((p) => !seen.has(p.id))];
        });
        setNext(body.next || null);
        setStatus('ready');
      } catch {
        if (id === seq.current && !cursor) setStatus('error');
      } finally {
        if (cursor) setMore(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab, topic, query?.sort, query?.filter, query?.builds],
  );

  useEffect(() => {
    load(null);
  }, [load, refreshKey]);

  /* Infinite scroll: load the next page as the sentinel nears the viewport. */
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !next || status !== 'ready' || typeof IntersectionObserver === 'undefined')
      return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !more) load(next);
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [next, status, more, load]);

  const topicLabel = topics.find((t) => t.slug === topic)?.label;
  const saved = tab === 'saved';

  return (
    <section aria-labelledby="community-feed-title" data-task-target="community-feed">
      <h2 className={s.srOnly} id="community-feed-title">
        Community feed
      </h2>
      <div id="community-feed-panel">
        <div className={s.posts}>
          {pinnedPostId ? <PinnedDiscussion postId={pinnedPostId} onClose={onClosePinned} /> : null}

          {status === 'loading' ? (
            <>
              <PostSkeleton />
              <PostSkeleton />
              <PostSkeleton />
            </>
          ) : null}

          {status === 'error' ? (
            <div className={s.cardError} role="alert">
              <span>Couldn&apos;t load the feed.</span>
              <button type="button" className={s.textAct} onClick={() => load(null)}>
                Retry
              </button>
            </div>
          ) : null}

          {status === 'ready' && posts.length === 0 ? (
            <div className={s.feedEmpty}>
              {emptyText && !saved
                ? emptyText
                : saved
                  ? topicLabel
                    ? `No saved posts in ${topicLabel} yet`
                    : 'No saved posts yet'
                  : topicLabel
                    ? `No posts in ${topicLabel} yet`
                    : tab === 'following'
                      ? 'No posts from people you follow yet'
                      : 'No posts yet'}
              {saved ? (
                <button type="button" className={s.textAct} onClick={() => onTab('latest')}>
                  Browse latest
                  <i className="bi bi-arrow-right" aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className={s.textAct} onClick={onNewPost}>
                  Write a post
                  <i className="bi bi-arrow-right" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : null}

          {status === 'ready'
            ? posts.map((p) => (
                <FeedPostCard
                  key={p.id}
                  post={p}
                  topicIndex={topics.findIndex((t) => t.slug === p.topic_slug)}
                  myId={myId}
                  onTopic={onTopic}
                  followingIds={followingIds}
                  onFollowChange={onFollowChange}
                  onDeleted={(id) => setPosts((list) => list.filter((x) => x.id !== id))}
                  onBlocked={(uid) => setPosts((list) => list.filter((x) => x.author?.id !== uid))}
                  onUnsaved={
                    saved ? (id) => setPosts((list) => list.filter((x) => x.id !== id)) : undefined
                  }
                />
              ))
            : null}

          {status === 'ready' && next ? (
            <>
              <div ref={sentinel} className={s.sentinel} aria-hidden="true" />
              <button
                type="button"
                className={`${s.textAct} ${s.loadMore}`}
                onClick={() => load(next)}
                disabled={more}
              >
                {more ? 'Loading' : 'Load more'}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
