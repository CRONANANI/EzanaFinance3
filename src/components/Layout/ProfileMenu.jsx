'use client';

/**
 * ProfileMenu (Dec 6 2026): the account card in the top navigation. Replaces the separate
 * profile, settings and log out icons: the profile icon opens one card with the signed-in
 * user, the account actions and the Getting started progress. Adapted from the founder's
 * "Profile Menu (Clean)" reference to JSX on Ezana tokens (profile-menu.css, class prefix
 * pmn-); the card takes the app's standard menu surface (branding guide 6.7).
 *
 *   Who        name and email, with the shared Avatar (own photo from /api/profile/me)
 *   Actions    My profile, Settings, Help Center, Log out (real routes only)
 *   Version    Personal, Partner, Organization: only those the account may open, the one
 *              in use marked; shown when there is more than one (useEnvironments)
 *   Progress   Getting started: tasks done of the total and the next task, from
 *              /api/onboarding/checklist (the same source as the checklist panel);
 *              hidden once everything is done or when it cannot be loaded
 *
 * Behaviour: the trigger is a button (aria-haspopup="menu", aria-expanded); the card opens
 * under it, right-aligned. Arrow keys, Home and End move between the actions; Escape, a click
 * outside or a route change closes it and focus returns to the trigger. Desktop only, like
 * the icons it replaces: on phones the menu drawer keeps Settings and Log out.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Avatar } from '@/components/ds/Avatar';
import { useEnvironments } from '@/hooks/useEnvironments';
import { useChecklistProgress } from '@/hooks/useChecklistProgress';
import { demoEndDate, demoMenu, isDemoScoped } from '@/lib/auth/demo-scope';
import './profile-menu.css';

const count = new Intl.NumberFormat('en');
const finite = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/** The account items: real routes only, Bootstrap Icons. */
export function accountItems(userId) {
  return [
    userId
      ? { id: 'profile', label: 'My profile', icon: 'bi-person', href: `/profile/${userId}` }
      : null,
    { id: 'settings', label: 'Settings', icon: 'bi-gear', href: '/settings' },
    { id: 'help', label: 'Help Center', icon: 'bi-question-circle', href: '/help-center' },
    { id: 'logout', label: 'Log out', icon: 'bi-box-arrow-right', danger: true },
  ].filter(Boolean);
}

/** Getting started progress as the card's last row. Fetched only while the card is open. */
function SetupProgress({ onNavigate }) {
  const p = useChecklistProgress();
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(t);
  }, []);
  if (p.loading || p.error || p.allDone) return null;
  const total = Math.max(0, finite(p.total));
  const done = Math.min(total, Math.max(0, finite(p.doneCount)));
  if (!total) return null;
  const ratio = done / total;
  const next = p.nextTask;
  return (
    <div className="pmn-setup" data-filled={filled ? '' : undefined}>
      <div className="pmn-setup__head">
        <span className="pmn-setup__title" id="pmn-setup-title">
          Getting started
        </span>
        <span className="pmn-setup__count">
          {count.format(done)}/{count.format(total)}
        </span>
      </div>
      <span
        className="pmn-track"
        role="progressbar"
        aria-labelledby="pmn-setup-title"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${total} tasks done`}
      >
        <span className="pmn-fill" style={{ '--pmn-ratio': ratio }} />
      </span>
      {next?.href ? (
        <Link href={next.href} className="pmn-next" role="menuitem" onClick={onNavigate}>
          <span className="pmn-next__label" title={next.title}>
            <span className="pmn-next__hint">Next:</span> {next.title}
          </span>
          <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

/** Which version of Ezana is open, and the others this account may open. */
function Environments() {
  const { context, environments, pending, error, choose } = useEnvironments();
  if (environments.length < 2) return null;
  return (
    <div className="pmn-env" role="group" aria-label="Version of Ezana">
      <span className="pmn-env__title" aria-hidden="true">
        Using
      </span>
      {environments.map((e) => (
        <button
          key={e.id}
          type="button"
          role="menuitemradio"
          data-native-button
          aria-checked={e.id === context}
          aria-busy={pending === e.id}
          aria-disabled={pending !== null}
          className="pmn-item"
          onClick={() => pending === null && choose(e.id)}
        >
          <i className={`bi ${e.icon} pmn-item__icon`} aria-hidden="true" />
          <span className="pmn-item__label">{pending === e.id ? 'Opening' : e.label}</span>
          {e.id === context ? <i className="bi bi-check2 pmn-env__on" aria-hidden="true" /> : null}
        </button>
      ))}
      {error ? (
        <p className="pmn-env__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ProfileMenu({ user, onLogout }) {
  const id = useId();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const cardRef = useRef(null);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  /* The user's own name and photo, once per session of the nav. */
  useEffect(() => {
    if (!user?.id) return undefined;
    let alive = true;
    fetch('/api/profile/me', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setMe(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user?.id]);

  /* A route change closes it. */
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  /* Outside click and Escape close it; opening focuses the first action. */
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) close(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(true);
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    const first = cardRef.current?.querySelector('[role="menuitem"]');
    first?.focus();
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  /* Arrow keys move between the actions, like a native menu. */
  const onKeyDown = (e) => {
    const items = [...(cardRef.current?.querySelectorAll('[role^="menuitem"]') || [])];
    const i = items.indexOf(document.activeElement);
    const n = items.length;
    const next =
      e.key === 'ArrowDown'
        ? (i + 1) % n
        : e.key === 'ArrowUp'
          ? (i - 1 + n) % n
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? n - 1
              : e.key === 'Tab'
                ? -1
                : null;
    if (next === null) return;
    if (next === -1) {
      close(false);
      return;
    }
    e.preventDefault();
    items[next]?.focus();
  };

  if (!user?.id) return null;
  const demo = isDemoScoped(user.app_metadata);
  const email = demo ? `Ends ${demoEndDate(user)}` : user.email || '';
  const name = me?.name || user.user_metadata?.full_name || '';
  const items = demoMenu(accountItems(user.id), user);

  return (
    <span className="pmn" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        data-native-button
        className="nav-action-tap nav-account-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        title="Account"
        aria-label="Account menu"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="nav-action-inner nav-profile-icon">
          <i className="bi bi-person-circle" aria-hidden="true" />
        </span>
      </button>

      {open ? (
        <div
          ref={cardRef}
          id={`${id}-menu`}
          className="pmn-card"
          role="menu"
          aria-label="Account"
          onKeyDown={onKeyDown}
        >
          <div className="pmn-user">
            <Avatar
              name={name || undefined}
              seed={`u:${user.id}`}
              src={me?.avatarUrl || undefined}
              size={32}
              decorative
            />
            <span className="pmn-who">
              {name ? (
                <span className="pmn-name" title={name}>
                  {name}
                </span>
              ) : null}
              {email ? (
                <span className="pmn-email" title={email}>
                  {email}
                </span>
              ) : null}
            </span>
          </div>

          <Environments />

          <div className="pmn-items">
            {items.map((item) =>
              item.href ? (
                <Link
                  key={item.id}
                  href={item.href}
                  role="menuitem"
                  className="pmn-item"
                  onClick={() => close(false)}
                >
                  <i className={`bi ${item.icon} pmn-item__icon`} aria-hidden="true" />
                  <span className="pmn-item__label">{item.label}</span>
                </Link>
              ) : (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  data-native-button
                  className={`pmn-item${item.danger ? ' pmn-item--danger' : ''}`}
                  onClick={() => {
                    close(false);
                    onLogout?.();
                  }}
                >
                  <i className={`bi ${item.icon} pmn-item__icon`} aria-hidden="true" />
                  <span className="pmn-item__label">{item.label}</span>
                </button>
              ),
            )}
          </div>

          {demo ? null : <SetupProgress onNavigate={() => close(false)} />}
        </div>
      ) : null}
    </span>
  );
}

export default ProfileMenu;
