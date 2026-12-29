'use client';

/**
 * One post in the Community feed, one card for every post type: byline, topic, title and
 * preview (with an image or a compact chart beside them when there is room), the financial
 * context line, attachments and poll, then the actions; the title is the primary link (it opens the discussion), so the
 * buttons stay separately reachable. Like and save are optimistic and roll
 * back on failure. "View discussion" opens the replies inline.
 *
 * A post also shows what its author attached when writing it: the partner
 * post format, the ticker embed and its period, their conviction, the
 * disclosure, and the poll (results as rows, voting through the existing
 * PATCH /api/community/posts). Deleting confirms in a dialog.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import s from '@/app/(dashboard)/community/community.module.css';
import ContentActionsMenu from '@/components/moderation/ContentActionsMenu';
import { ActionButton, Modal } from '@/components/ds';
import { getPostType } from '@/lib/post-types';
import { Avatar, TickerChip, TopicMark, VerifiedBadge } from './primitives';
import { k } from '@/components/dashboard/kit';
import { sendJson } from './useCommunityResource';
import { DiscussionThread } from './DiscussionThread';
import { ReactionBar } from '@/components/ui/reaction-bar-clean';
import { groupNumber, relativeTime } from '@/lib/community/redesign';
import { kindBadge } from '@/lib/community/v3';
import { PostAttachment, PostChart } from './PostExtras';

/** "Analyst Take" -> "Analyst take" (the guide asks for sentence case). */
const sentenceCase = (v) => {
  const t = String(v || '');
  return t.charAt(0) + t.slice(1).toLowerCase();
};

/** The first ticker the author attached as a chart (not one merely named). */
function embedSymbolOf(post) {
  const sym = post.ticker_embed?.symbols?.[0];
  const v = typeof sym === 'string' ? sym : sym?.symbol;
  return v && /^[A-Z.]{1,6}$/i.test(v) ? v.toUpperCase() : null;
}

function postLink(id) {
  if (typeof window === 'undefined') return `/community?post=${id}`;
  return `${window.location.origin}/community?post=${encodeURIComponent(id)}`;
}

function OwnPostMenu({ post, onDeleted, onCopied, onError }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      await sendJson(`/api/community/posts?post_id=${encodeURIComponent(post.id)}`, {
        method: 'DELETE',
      });
      setConfirming(false);
      onDeleted?.(post.id);
    } catch (e) {
      setConfirming(false);
      onError?.(e.message || 'That post was not deleted. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={s.menuWrap}>
      <button
        type="button"
        className={s.iconAct}
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        <i className="bi bi-three-dots" aria-hidden="true" />
      </button>
      {open ? (
        <div className={s.menu} role="menu">
          <button
            type="button"
            role="menuitem"
            className={s.popItem}
            onClick={() => {
              onCopied();
              setOpen(false);
            }}
          >
            <i className="bi bi-link-45deg" aria-hidden="true" /> Copy link
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${s.popItem} ${s.popDanger}`}
            onClick={() => {
              setOpen(false);
              setConfirming(true);
            }}
          >
            <i className="bi bi-trash" aria-hidden="true" /> Delete
          </button>
        </div>
      ) : null}
      <Modal
        open={confirming}
        onClose={() => (busy ? null : setConfirming(false))}
        title="Delete this post?"
        size="sm"
        footer={
          <div className={s.confirmActions}>
            <ActionButton onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </ActionButton>
            <button type="button" className={s.dangerLink} onClick={remove} disabled={busy}>
              {busy ? 'Deleting' : 'Delete post'}
            </button>
          </div>
        }
      >
        <p className={s.confirmText}>
          The post and its discussion are removed for everyone. This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}

/**
 * A poll: each option with its share, its vote count and a thin bar. The member's own choice is
 * emerald and carries a check. Choosing an option votes (or moves the vote); sample polls stay on
 * screen.
 */
function PostPoll({ postId, poll, myVote, isDemo, onError }) {
  const [state, setState] = useState(poll);
  const [vote, setVote] = useState(myVote || null);
  const [busy, setBusy] = useState(false);
  const total = state.options.reduce((n, o) => n + o.votes, 0);

  const choose = async (optId) => {
    if (busy || optId === vote) return;
    const before = { state, vote };
    setState((st) => ({
      ...st,
      options: st.options.map((o) => ({
        ...o,
        votes: Math.max(0, o.votes + (o.id === optId ? 1 : 0) - (o.id === vote ? 1 : 0)),
      })),
    }));
    setVote(optId);
    if (isDemo) return;
    setBusy(true);
    try {
      const res = await sendJson('/api/community/posts', {
        method: 'PATCH',
        body: { post_id: postId, option_id: optId },
      });
      if (res.poll_data?.options) {
        setState((st) => ({
          ...st,
          options: res.poll_data.options.map((o) => ({
            id: String(o.id),
            label: String(o.label || ''),
            votes: Math.max(0, Number(o.votes) || 0),
          })),
        }));
      }
      if (res.my_vote) setVote(String(res.my_vote));
    } catch {
      setState(before.state);
      setVote(before.vote);
      onError?.('Your vote did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.poll} role="group" aria-label={state.question || 'Poll'}>
      {state.question ? <p className={s.pollQ}>{state.question}</p> : null}
      {state.options.map((o) => {
        const pct = total > 0 ? Math.round((o.votes / total) * 100) : 0;
        return (
          <button
            key={o.id}
            type="button"
            className={s.pollOpt}
            aria-pressed={vote === o.id}
            disabled={busy}
            onClick={() => choose(o.id)}
          >
            <span className={s.pollLabel}>
              <span className={s.ellipsis}>{o.label}</span>
              {vote === o.id ? (
                <i className="bi bi-check-lg" role="img" aria-label="Your vote" />
              ) : null}
            </span>
            <span className={s.pollPct}>
              <strong>{pct}%</strong> {groupNumber(o.votes)} {o.votes === 1 ? 'vote' : 'votes'}
            </span>
            <span className={s.bar} aria-hidden="true">
              <span style={{ width: `${pct}%` }} />
            </span>
          </button>
        );
      })}
      <p className={s.cv3Note}>
        {groupNumber(total)} {total === 1 ? 'vote' : 'votes'}. Member views, not a forecast.
      </p>
    </div>
  );
}

export function FeedPostCard({
  post,
  myId,
  onTopic,
  onDeleted,
  onBlocked,
  onUnsaved,
  defaultOpen = false,
  topicIndex = 0,
  followingIds,
  onFollowChange,
}) {
  const [liked, setLiked] = useState(post.liked_by_me);
  const [likes, setLikes] = useState(post.likes_count);
  const [saved, setSaved] = useState(post.saved_by_me);
  const [comments, setComments] = useState(post.comments_count);
  const [threadOpen, setThreadOpen] = useState(defaultOpen);
  const [flash, setFlash] = useState('');
  const own = myId && post.author?.id === myId;
  /* Sample posts (admin and demo accounts only) have no profile page, and
     their likes and saves stay on this screen. */
  const isDemo = Boolean(post.is_demo);
  const profileHref = isDemo
    ? '/community'
    : post.author?.username
      ? `/profile/${encodeURIComponent(post.author.username)}`
      : `/community/profile/${post.author?.id}`;

  const format = getPostType(post.post_type);
  /* v3 kinds (Research Analysis, Investment Thesis, Sonar share, ...). */
  const kind = sentenceCase(format?.label || kindBadge(post.post_type)?.label);
  const chartSymbol = !post.image_url && embedSymbolOf(post);
  const authorId = post.author?.id;
  const canFollow = !own && !isDemo && authorId && followingIds instanceof Set;
  const [following, setFollowing] = useState(() =>
    canFollow ? followingIds.has(authorId) : false,
  );
  useEffect(() => {
    if (canFollow) setFollowing(followingIds.has(authorId));
  }, [canFollow, followingIds, authorId]);
  const toggleFollow = async () => {
    const next = !following;
    setFollowing(next);
    try {
      await sendJson('/api/community/follow', {
        body: { target_user_id: authorId, action: next ? 'follow' : 'unfollow' },
      });
      onFollowChange?.(authorId, next);
    } catch {
      setFollowing(!next);
      say('That did not save. Try again.');
    }
  };
  const embedSymbols = post.ticker_embed?.symbols || [];
  /* The mentioned ticker first, then any embedded symbols not already shown. */
  const tickers = [
    ...new Set(
      [post.mentioned_ticker, ...embedSymbols].filter(Boolean).map((t) => t.toUpperCase()),
    ),
  ].slice(0, 3);
  const hasMeta =
    tickers.length > 0 || post.conviction_pct != null || Boolean(post.disclosure) || false;

  const say = (msg) => {
    setFlash(msg);
    setTimeout(() => setFlash(''), 2600);
  };

  const toggleLike = async () => {
    const next = !liked;
    setLiked(next);
    setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    if (isDemo) return;
    try {
      await sendJson('/api/community/posts/like', {
        body: { post_id: post.id, action: next ? 'like' : 'unlike' },
      });
    } catch {
      setLiked(!next);
      setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
      say('Your like did not save. Try again.');
    }
  };

  const toggleSave = async () => {
    const next = !saved;
    setSaved(next);
    if (isDemo) return;
    try {
      await sendJson('/api/community/posts/save', {
        body: { post_id: post.id, action: next ? 'save' : 'unsave' },
      });
      /* On the Saved tab, an unsaved post leaves the list. */
      if (!next) onUnsaved?.(post.id);
    } catch {
      setSaved(!next);
      say('That did not save. Try again.');
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(postLink(post.id));
      say('Link copied');
    } catch {
      say('Copy failed');
    }
  };

  const share = async () => {
    const url = postLink(post.id);
    if (navigator.share) {
      try {
        await navigator.share({ title: post.title, url });
        return;
      } catch {
        /* dismissed: fall through to copy */
      }
    }
    copyLink();
  };

  return (
    <article className={s.post} aria-labelledby={`post-${post.id}-title`}>
      <Link href={profileHref} className={s.postAvatar} tabIndex={-1} aria-hidden="true">
        <Avatar src={post.author?.avatar_url} name={post.author?.name} size={40} />
      </Link>
      <div className={s.postBody}>
        <div className={s.postMeta}>
          <div className={s.byline}>
            <Link href={profileHref} className={s.author}>
              {post.author?.name || 'Member'}
            </Link>
            {post.author?.is_partner ? <VerifiedBadge /> : null}
            <time dateTime={post.created_at} title={new Date(post.created_at).toLocaleString()}>
              {relativeTime(post.created_at)}
            </time>
            {kind ? <span className={s.kind}>{kind}</span> : null}
            {isDemo ? (
              <span className={s.sampleTag} title="Made-up content, shown to preview accounts only">
                Sample
              </span>
            ) : null}
            {canFollow ? (
              <button
                type="button"
                className={s.cv3FollowLink}
                aria-pressed={following}
                onClick={toggleFollow}
                aria-label={`${following ? 'Unfollow' : 'Follow'} ${post.author?.name || 'member'}`}
              >
                {following ? 'Following' : 'Follow'}
              </button>
            ) : null}
          </div>
          <div className={s.postTools}>
            {flash ? (
              <span className={s.flash} role="status">
                {flash}
              </span>
            ) : null}
            <button
              type="button"
              className={s.iconAct}
              aria-pressed={saved}
              aria-label={saved ? 'Remove from saved' : 'Save post'}
              onClick={toggleSave}
            >
              <i
                className={`bi ${saved ? 'bi-bookmark-fill' : 'bi-bookmark'}`}
                aria-hidden="true"
              />
            </button>
            {own ? (
              <OwnPostMenu post={post} onDeleted={onDeleted} onCopied={copyLink} onError={say} />
            ) : (
              <ContentActionsMenu
                contentType="post"
                contentId={post.id}
                authorId={post.author?.id}
                authorName={post.author?.name}
                onBlocked={onBlocked}
              />
            )}
          </div>
        </div>

        {post.topic_label ? (
          <button type="button" className={s.topicLink} onClick={() => onTopic?.(post.topic_slug)}>
            <TopicMark index={topicIndex} />
            {post.topic_label}
          </button>
        ) : null}

        <div className={s.postMain}>
          <div className={s.postText}>
            <h3 className={s.postTitle} id={`post-${post.id}-title`}>
              <button type="button" onClick={() => setThreadOpen(true)} aria-expanded={threadOpen}>
                {post.title}
              </button>
            </h3>
            {post.excerpt ? <p className={s.excerpt}>{post.excerpt}</p> : null}
            {hasMeta ? (
              <div className={s.metaLine}>
                {tickers.map((t) => (
                  <TickerChip key={t} ticker={t} />
                ))}
                {post.ticker_embed?.period && embedSymbols.length ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={s.num}>{post.ticker_embed.period}</span>
                  </>
                ) : null}
                {post.conviction_pct != null ? (
                  <>
                    {tickers.length ? <span aria-hidden="true">·</span> : null}
                    <span>
                      Conviction <span className={s.metaValue}>{post.conviction_pct}%</span>
                    </span>
                  </>
                ) : null}
                {post.disclosure ? (
                  <>
                    {tickers.length || post.conviction_pct != null ? (
                      <span aria-hidden="true">·</span>
                    ) : null}
                    <span>Disclosure: {post.disclosure}</span>
                  </>
                ) : null}
              </div>
            ) : null}
            {post.post_type === 'thesis' ? (
              <p className={s.cv3Disclaimer}>
                <i className="bi bi-info-circle" aria-hidden="true" /> A member&apos;s view, not
                verified financial advice.
              </p>
            ) : null}
          </div>
          {post.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={s.thumb} src={post.image_url} alt="" loading="lazy" decoding="async" />
          ) : chartSymbol ? (
            <div className={s.cv3PostChart}>
              <PostChart symbol={chartSymbol} period={post.ticker_embed?.period || '1M'} />
            </div>
          ) : null}
        </div>
        <PostAttachment attachment={post.attachment} />
        {post.poll ? (
          <PostPoll
            postId={post.id}
            poll={post.poll}
            myVote={post.my_vote}
            isDemo={isDemo}
            onError={say}
          />
        ) : null}

        <div className={s.actions}>
          {/* Nov 30 2026: the affectUI Reaction Bar (clean, no outlines). Like is the post's
              upvote; comment opens the discussion; share opens the share sheet. */}
          <ReactionBar
            className={s.reactionBar}
            actions={['like', 'comment', 'share']}
            toggles={['like']}
            verbs={{ like: liked ? 'Remove upvote' : 'Upvote' }}
            reactions={{
              like: { count: likes, active: liked },
              comment: { count: comments },
              share: { count: post.reposts_count },
            }}
            expanded={{ comment: threadOpen }}
            onReact={(key) => key === 'like' && toggleLike()}
            onAction={(key) => {
              if (key === 'comment') setThreadOpen((v) => !v);
              else if (key === 'share') share();
            }}
          />
          <button
            type="button"
            className={`${k.link} ${s.textAct}`}
            aria-expanded={threadOpen}
            onClick={() => setThreadOpen((v) => !v)}
          >
            {threadOpen ? 'Hide discussion' : 'View discussion'}
            <i
              className={`bi ${threadOpen ? 'bi-chevron-up' : 'bi-arrow-right'}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {threadOpen ? (
          <DiscussionThread postId={post.id} onReplied={() => setComments((n) => n + 1)} />
        ) : null}
      </div>
    </article>
  );
}
