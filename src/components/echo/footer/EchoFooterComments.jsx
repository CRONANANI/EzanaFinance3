'use client';

import { useId, useState, useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import Link from 'next/link';
import { ActionButton } from '@/components/ds/ActionButton';
import { Avatar } from '@/components/ds/Avatar';
import { EchoField } from '@/components/echo/article/EchoField';
import { SaveAuthPrompt } from '@/components/echo/EchoSaveButton';
import ContentActionsMenu from '@/components/moderation/ContentActionsMenu';
import { useCommunityTerms } from '@/components/moderation/useCommunityTerms';

function formatCommentDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export function EchoFooterComments({ articleId }) {
  const { isAuthenticated, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [comments, setComments] = useState([]);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [error, setError] = useState('');
  const id = useId();
  const textareaRef = useRef(null);
  const { ensureAccepted, termsModal } = useCommunityTerms();

  const redirectParam = encodeURIComponent(pathname || `/ezana-echo/${articleId}`);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/echo/comments?articleId=${encodeURIComponent(articleId)}`, {
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setComments(data.comments || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [articleId]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.max(80, textareaRef.current.scrollHeight)}px`;
    }
  }, [body]);

  const handleSubmit = async () => {
    if (!body.trim()) return;
    if (!isAuthenticated) {
      setShowAuthPrompt(true);
      return;
    }
    /* Community guidelines are agreed once, before the first comment. */
    if (!(await ensureAccepted())) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/echo/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ articleId, content: body.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        const next = data.comment || data;
        setComments((prev) => [...prev, next]);
        setBody('');
      } else {
        setError('Your response was not posted. It is still here; try again in a moment.');
      }
    } catch {
      setError('Your response was not posted. It is still here; try again in a moment.');
    }
    setSubmitting(false);
  };

  const handleKeyDown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const userLabel = isAuthenticated
    ? user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'You'
    : 'Guest';

  return (
    <section className="echo-footer-comments" id="echo-comments">
      {termsModal}
      <h2 className="echo-footer-heading">Comments</h2>
      {comments.length === 0 ? (
        <p className="echo-footer-lede">No responses yet.</p>
      ) : (
        <p className="echo-footer-lede">
          {comments.length} {comments.length === 1 ? 'response' : 'responses'}.
        </p>
      )}

      {comments.length > 0 && (
        <div className="echo-comments-list">
          {comments.map((c) => (
            <div key={c.id} className="echo-comments-item">
              <Avatar
                name={c.author?.name || 'Reader'}
                src={c.author?.avatarUrl}
                size={32}
                decorative
              />
              <div className="echo-comments-item-main">
                <div className="echo-comments-item-meta">
                  <b>{c.author?.name || 'Reader'}</b>
                  {c.createdAt && ` · ${formatCommentDate(c.createdAt)}`}
                  <ContentActionsMenu
                    className="echo-comments-item-menu"
                    contentType="echo_comment"
                    contentId={c.id}
                    authorId={c.userId}
                    authorName={c.author?.name || 'this reader'}
                    onBlocked={(id) => setComments((prev) => prev.filter((x) => x.userId !== id))}
                  />
                </div>
                <div className="echo-comments-item-body">{c.content}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="echo-comments-composer">
        <label className="echo-footer-subheading" htmlFor={id}>
          Your response
        </label>
        <div className="echo-field-line">
          <EchoField
            as="textarea"
            id={id}
            ref={textareaRef}
            invalid={Boolean(error)}
            placeholder="Write a thoughtful response…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={3}
          />
        </div>
        {error ? (
          <p className="echo-field-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="echo-comments-composer-footer">
          <div className="echo-comments-composer-meta">
            Posting as <b>{userLabel}</b>.{' '}
            <Link href={`/community?article=${encodeURIComponent(articleId)}`}>
              Discuss it in Community
            </Link>
          </div>
          <ActionButton
            variant="primary"
            onClick={handleSubmit}
            disabled={!body.trim() || submitting}
          >
            {submitting ? 'Posting…' : 'Post'}
          </ActionButton>
        </div>
      </div>

      {showAuthPrompt && (
        <SaveAuthPrompt
          icon="bi-chat-text"
          headline="Sign in to comment"
          body="Create a free account to share your thoughts on this article and join the discussion with other readers."
          onClose={() => setShowAuthPrompt(false)}
          onSignUp={() => router.push(`/auth/signup?redirect=${redirectParam}`)}
          onSignIn={() => router.push(`/auth/signin?redirect=${redirectParam}`)}
        />
      )}
    </section>
  );
}
