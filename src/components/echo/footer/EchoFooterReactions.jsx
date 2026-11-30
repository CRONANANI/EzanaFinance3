'use client';

/**
 * EchoFooterReactions (Nov 30 2026): the affectUI Reaction Bar at the bottom of every Echo
 * article. Real counts only, from /api/echo/engagement:
 *   like     the article's like (echo_article_likes), the same record as "Worth it" below,
 *            so both stay in step through the `echo:like-changed` window event
 *   comment  the comment count; pressing it scrolls to the Comments section
 *   share    the share sheet (or copy link); no stored share count, so it shows no number
 * Signed-out readers who press like get the same sign-in prompt as Worth it.
 */
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { SaveAuthPrompt } from '@/components/echo/EchoSaveButton';
import { ReactionBar } from '@/components/ui/reaction-bar-clean';

export const ECHO_LIKE_EVENT = 'echo:like-changed';

export function announceEchoLike(articleId, liked, count) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(ECHO_LIKE_EVENT, { detail: { articleId, liked, count } }));
}

export function EchoFooterReactions({ articleId, articleTitle, articleTracker }) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(0);
  const [comments, setComments] = useState(0);
  const [prompt, setPrompt] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/echo/engagement?articleId=${encodeURIComponent(articleId)}`, {
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        setLikes(d.like_count ?? d.likeCount ?? 0);
        setLiked(Boolean(d.user_has_liked ?? d.userHasLiked));
        setComments(d.comment_count ?? d.commentCount ?? 0);
      })
      .catch(() => {});
    const onLike = (e) => {
      if (e.detail?.articleId !== articleId) return;
      setLiked(Boolean(e.detail.liked));
      if (Number.isFinite(e.detail.count)) setLikes(e.detail.count);
    };
    window.addEventListener(ECHO_LIKE_EVENT, onLike);
    return () => {
      cancelled = true;
      window.removeEventListener(ECHO_LIKE_EVENT, onLike);
    };
  }, [articleId]);

  const toggleLike = async (next) => {
    const prev = { liked, likes };
    setLiked(next.active);
    setLikes(next.count);
    try {
      const res = await fetch('/api/echo/like', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ articleId }),
      });
      if (!res.ok) throw new Error('like failed');
      const d = await res.json();
      const on = Boolean(d.user_has_liked ?? d.liked);
      const n = d.like_count ?? d.likeCount ?? next.count;
      setLiked(on);
      setLikes(n);
      announceEchoLike(articleId, on, n);
    } catch {
      setLiked(prev.liked);
      setLikes(prev.likes);
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/ezana-echo/${articleId}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: articleTitle, url });
        articleTracker?.recordShare?.('native');
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        articleTracker?.recordShare?.('link');
      }
    } catch {
      /* dismissed */
    }
  };

  const toComments = () => {
    const el = document.getElementById('echo-comments');
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    el.querySelector('textarea')?.focus({ preventScroll: true });
  };

  const redirect = encodeURIComponent(pathname || `/ezana-echo/${articleId}`);

  return (
    <section className="echo-footer-reactions" aria-label="React to this article">
      <ReactionBar
        actions={['like', 'comment', 'share']}
        /* Signed out, like is a plain action that opens the sign-in prompt instead of toggling. */
        toggles={isAuthenticated ? ['like'] : []}
        reactions={{ like: { count: likes, active: liked }, comment: { count: comments } }}
        onReact={(key, next) => key === 'like' && toggleLike(next)}
        onAction={(key) => {
          if (key === 'like') setPrompt(true);
          else if (key === 'comment') toComments();
          else if (key === 'share') share();
        }}
      />
      {prompt ? (
        <SaveAuthPrompt
          icon="bi-heart-fill"
          headline="Sign in to react"
          body="Create a free account to like Echo articles and join the discussion."
          onClose={() => setPrompt(false)}
          onSignUp={() => router.push(`/auth/signup?redirect=${redirect}`)}
          onSignIn={() => router.push(`/auth/signin?redirect=${redirect}`)}
        />
      ) : null}
    </section>
  );
}
