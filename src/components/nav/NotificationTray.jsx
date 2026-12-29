'use client';

/**
 * NotificationTray (Nov 30 2026): replaces the top-left bell. A very small version of the
 * affectUI Notification Stack sits in the top-right of the navbar with the unread count; clicking
 * it opens a modal holding the full stack, where the member works through notifications one at
 * a time: click a card (or its button) to go to its page, or x to delete it. A notification that
 * leads outside Ezana asks first ("You are leaving Ezana").
 *
 * Data, marking read, deleting and click tracking are the same as the old bell panel
 * (user_notifications, the friend-request feed, the realtime channel, /api/notifications/track).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { supabase } from '@/lib/supabase-browser';
import { mapDbNotification } from '@/components/NavNotifications';
import { NotificationStack } from '@/components/ui/notification-stack-clean';
import { notificationDestination, notificationSummary } from '@/lib/notifications/destination';
import './notification-tray.css';

const PATTERNS = {
  market_news: 'rays',
  city_news: 'rays',
  'inside-the-capitol': 'grid',
  watchlist: 'grid',
};

function cleanTitle(title) {
  return String(title || '')
    .replace(/[\u{1F534}\u{1F7E1}\u{1F7E2}\u{1F7E0}\u{26AA}\u{26AB}]️?\s*/gu, '')
    .trim();
}

function ago(ts) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const track = (event_type, event_data) =>
  fetch('/api/notifications/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({ event_type, event_data }),
  }).catch(() => {});

export function NotificationTray() {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(null); // { href, label, n } awaiting confirmation
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef(null);
  const dialogRef = useRef(null);
  useEffect(() => setMounted(true), []);

  /* Load: friend requests + the latest 50 stored notifications. */
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setItems([]);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const [fr, db] = await Promise.all([
          fetch('/api/community/friend-request').then((r) => (r.ok ? r.json() : { requests: [] })),
          supabase
            .from('user_notifications')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(50),
        ]);
        if (cancelled) return;
        const friends = (fr.requests || []).map((r) => ({
          id: `fr-${r.id}`,
          type: 'community',
          title: `${r.sender_name} sent you a friend request`,
          content: 'Accept to connect and follow each other.',
          time: new Date(r.created_at).getTime(),
          read: false,
          badge: 'Community',
          tickers: [],
          friendRequestId: r.id,
        }));
        const rows = !db.error && Array.isArray(db.data) ? db.data.map(mapDbNotification) : [];
        setItems([...friends, ...rows]);
      } catch {
        if (!cancelled) setItems([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  /* Realtime: new notifications join the front of the stack. */
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;
    const channel = supabase
      .channel(`user-notifications-tray:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'user_notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const row = payload?.new;
          if (!row) return;
          setItems((prev) =>
            prev.some((n) => n.id === row.id) ? prev : [mapDbNotification(row), ...prev],
          );
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated, user?.id]);

  const unread = items.filter((n) => !n.read).length;

  const markRead = useCallback(async (n) => {
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    if (String(n.id).startsWith('fr-')) return;
    try {
      await supabase.from('user_notifications').update({ read: true }).eq('id', n.id);
    } catch {
      /* table missing or RLS */
    }
  }, []);

  const remove = useCallback(async (n) => {
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    if (String(n.id).startsWith('fr-')) return;
    track('notification_dismiss', { notification_id: n.id, type: n.type });
    try {
      await supabase.from('user_notifications').delete().eq('id', n.id);
    } catch {
      /* table missing or RLS */
    }
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setLeaving(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  const go = useCallback(
    (n, dest) => {
      markRead(n);
      if (!String(n.id).startsWith('fr-'))
        track('notification_click', { notification_id: n.id, type: n.type, href: dest.href });
      if (dest.external) {
        window.open(dest.href, '_blank', 'noopener,noreferrer');
        setLeaving(null);
        return;
      }
      setOpen(false);
      router.push(dest.href);
    },
    [markRead, router],
  );

  const openNotice = useCallback(
    (n) => {
      const dest = notificationDestination(n);
      if (dest.external) setLeaving({ ...dest, n });
      else go(n, dest);
    },
    [go],
  );

  /* The affectUI stack's notices: newest first, unread before read. */
  const byId = useMemo(() => new Map(items.map((n) => [n.id, n])), [items]);
  const notices = useMemo(
    () =>
      [...items]
        .sort((a, b) => Number(a.read) - Number(b.read) || b.time - a.time)
        .map((n) => {
          const dest = notificationDestination(n);
          const summary = notificationSummary(n.content);
          return {
            id: n.id,
            badge: `${n.badge || 'Notification'} · ${ago(n.time)}${n.read ? '' : ' · New'}`,
            title: cleanTitle(n.title) || 'Notification',
            text: summary || dest.label,
            pattern: PATTERNS[n.type] || 'orbit',
            action: {
              label: dest.external ? `Open ${dest.label}` : `Go to ${dest.label}`,
              external: !!dest.external,
              onClick: () => openNotice(n),
            },
          };
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items],
  );

  /* Modal: Escape closes (or backs out of the leaving warning), focus stays inside. */
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const raf = requestAnimationFrame(() => dialogRef.current?.focus());
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (leaving) setLeaving(null);
        else close();
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const f = [
          ...dialogRef.current.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])'),
        ].filter((el) => !el.closest('[inert]'));
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first || document.activeElement === dialogRef.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, leaving, close]);

  /* The server does not know who is signed in, so the first render in the browser says the same as
     the server's: nothing. */
  if (!mounted || !isAuthenticated) return null;

  const label = `Notifications: ${items.length}${unread ? `, ${unread} unread` : ''}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`ez-tray-trigger${unread ? ' has-unread' : ''}`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        onClick={() => setOpen(true)}
      >
        <span className="ez-tray-mini" aria-hidden="true">
          <span className="ez-tray-sheet is-back2" />
          <span className="ez-tray-sheet is-back1" />
          {/* The front card mirrors a notification card: a badge line, a title line, the count. */}
          <span className="ez-tray-sheet is-front">
            <span className="ez-tray-lines">
              <span className="ez-tray-line is-badge" />
              <span className="ez-tray-line" />
            </span>
            <span className="ez-tray-count">{items.length > 99 ? '99+' : items.length}</span>
          </span>
        </span>
      </button>

      {mounted && open
        ? createPortal(
            <div
              className="ez-tray-overlay"
              onMouseDown={(e) => e.target === e.currentTarget && close()}
            >
              <div
                ref={dialogRef}
                className="ez-tray-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="ez-tray-title"
                tabIndex={-1}
              >
                <header className="ez-tray-head">
                  <div>
                    <h2 id="ez-tray-title" className="ez-tray-title">
                      Notifications
                    </h2>
                    <p className="ez-tray-sub">
                      {items.length
                        ? `${unread} unread of ${items.length}. Open one to go to it, or delete it with x.`
                        : 'You are all caught up.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ez-tray-close"
                    aria-label="Close notifications"
                    onClick={close}
                  >
                    <i className="bi bi-x-lg" aria-hidden="true" />
                  </button>
                </header>

                {items.length ? (
                  <NotificationStack
                    className="ez-tray-stack"
                    notices={notices}
                    onOpen={(notice) => byId.get(notice.id) && openNotice(byId.get(notice.id))}
                    onDismiss={(notice) => byId.get(notice.id) && remove(byId.get(notice.id))}
                  />
                ) : (
                  <p className="ez-tray-empty">
                    <i className="bi bi-check2-circle" aria-hidden="true" /> No notifications right
                    now.
                  </p>
                )}

                {leaving ? (
                  <div
                    className="ez-tray-leave"
                    role="alertdialog"
                    aria-labelledby="ez-tray-leave-title"
                  >
                    <p id="ez-tray-leave-title" className="ez-tray-leave-title">
                      <i className="bi bi-box-arrow-up-right" aria-hidden="true" /> You are leaving
                      Ezana
                    </p>
                    <p className="ez-tray-leave-text">
                      This notification opens <strong>{leaving.label}</strong>, a website outside
                      Ezana, in a new tab. Ezana does not control its content.
                    </p>
                    <div className="ez-tray-leave-actions">
                      <button
                        type="button"
                        className="ez-tray-btn"
                        onClick={() => setLeaving(null)}
                      >
                        Stay on Ezana
                      </button>
                      <button
                        type="button"
                        className="ez-tray-btn is-primary"
                        autoFocus
                        onClick={() => go(leaving.n, leaving)}
                      >
                        Continue to {leaving.label}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export default NotificationTray;
