'use client';

/**
 * Follow City control for the market-analysis city drawer (Dec 4 2026).
 *
 * Not following: a primary "Follow city" button that opens the subscription popover.
 * Following: an emerald "Following" text button (or "Paused") that reopens it to edit, pause,
 * resume or unfollow. Push is opt-in inside the popover: the browser or phone permission is
 * requested only after the user ticks push and saves, never when they merely follow.
 */
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';
import { useNotifications } from '@/hooks/useNotifications';
import { enableNativePush } from '@/lib/native-push-client';
import { useIsNativeApp } from '@/components/native/useIsNativeApp';
import {
  FREQUENCY_LABELS,
  SUBSCRIPTION_FREQUENCIES,
  SUBSCRIPTION_TOPICS,
  TOPIC_OPTION_LABELS,
} from '@/lib/city-news/subscriptions';
import { useCitySubscriptions } from './useCitySubscriptions';

const DEFAULTS = { topics: ['all'], frequency: 'daily', channels: ['in_app'] };

export function FollowCity({ cityId, cityName }) {
  const { user } = useAuth();
  const subs = useCitySubscriptions({ enabled: !!user });
  const sub = subs.list.find((s) => s.city_id === cityId) || null;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);

  if (!user) {
    return (
      <Link
        className="cnd-follow-btn cnd-follow-btn--primary"
        href={`/auth/signin?redirect=${encodeURIComponent(`/market-analysis?city=${cityId}`)}`}
      >
        <i className="bi bi-plus-lg" aria-hidden /> Follow city
      </Link>
    );
  }
  if (subs.status === 'unavailable') {
    return (
      <span className="cnd-follow-note" title={subs.error || undefined}>
        Following is not available yet
      </span>
    );
  }

  const following = !!sub;
  return (
    <div className="cnd-follow-wrap">
      <button
        ref={triggerRef}
        type="button"
        className={`cnd-follow-btn ${following ? 'cnd-follow-btn--on' : 'cnd-follow-btn--primary'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        disabled={subs.status === 'loading' && !following}
      >
        {following ? (
          <>
            <i className={`bi ${sub.enabled ? 'bi-check2' : 'bi-pause'}`} aria-hidden />
            {sub.enabled ? 'Following' : 'Paused'}
          </>
        ) : (
          <>
            <i className="bi bi-plus-lg" aria-hidden /> Follow city
          </>
        )}
      </button>
      {open ? (
        <FollowPopover
          cityId={cityId}
          cityName={cityName}
          sub={sub}
          save={subs.save}
          remove={subs.remove}
          onClose={() => {
            setOpen(false);
            requestAnimationFrame(() => triggerRef.current?.focus());
          }}
        />
      ) : null}
    </div>
  );
}

function FollowPopover({ cityId, cityName, sub, save, remove, onClose }) {
  const titleId = useId();
  const ref = useRef(null);
  const native = useIsNativeApp();
  const webPush = useNotifications();
  const [topics, setTopics] = useState(sub?.topics || DEFAULTS.topics);
  const [frequency, setFrequency] = useState(sub?.frequency || DEFAULTS.frequency);
  const [inApp, setInApp] = useState((sub?.channels || DEFAULTS.channels).includes('in_app'));
  const [push, setPush] = useState((sub?.channels || []).includes('push'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirmUnfollow, setConfirmUnfollow] = useState(false);

  useEffect(() => {
    ref.current?.querySelector('input, button')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.('.cnd-follow-btn'))
        onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [onClose]);

  const toggleTopic = (t) => {
    if (t === 'all') return setTopics(['all']);
    const rest = topics.filter((x) => x !== 'all');
    const next = rest.includes(t) ? rest.filter((x) => x !== t) : [...rest, t];
    setTopics(next.length ? next : ['all']);
  };

  const submit = async (e, enabledOverride) => {
    e?.preventDefault();
    setError(null);
    setNotice(null);
    let wantPush = push;
    let pushFailed = false;
    if (!inApp && !wantPush) {
      setError('Choose at least one way to be notified.');
      return;
    }
    setBusy(true);
    const hadPush = (sub?.channels || []).includes('push');
    if (wantPush && !hadPush) {
      /* The only place a push permission is requested: the user just turned push on. */
      let okPush = false;
      let why = null;
      if (native) okPush = await enableNativePush();
      else {
        const r = await webPush.subscribe();
        okPush = !!r?.success;
        why = r?.error || null;
      }
      if (!okPush) {
        wantPush = false;
        pushFailed = true;
        setPush(false);
        setNotice(
          `Push was not turned on${why ? ` (${why})` : ''}. ${inApp ? 'In-app alerts are on.' : ''}`.trim(),
        );
        if (!inApp) {
          setBusy(false);
          return;
        }
      }
    }
    try {
      await save({
        cityId,
        topics,
        frequency,
        channels: [inApp && 'in_app', wantPush && 'push'].filter(Boolean),
        enabled: enabledOverride ?? sub?.enabled ?? true,
      });
      if (enabledOverride == null && !pushFailed) onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const doUnfollow = async () => {
    setBusy(true);
    try {
      await remove(cityId);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div
      className="cnd-popover"
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      ref={ref}
    >
      <form onSubmit={submit}>
        <h4 id={titleId} className="cnd-popover-title">
          {sub ? `Your ${cityName} subscription` : `Follow ${cityName}`}
        </h4>

        <fieldset className="cnd-fieldset">
          <legend>Topics</legend>
          {SUBSCRIPTION_TOPICS.map((t) => (
            <label key={t} className="cnd-check">
              <input type="checkbox" checked={topics.includes(t)} onChange={() => toggleTopic(t)} />
              <span>{TOPIC_OPTION_LABELS[t]}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="cnd-fieldset">
          <legend>Frequency</legend>
          {SUBSCRIPTION_FREQUENCIES.map((f) => (
            <label key={f} className="cnd-check">
              <input
                type="radio"
                name={`freq-${cityId}`}
                value={f}
                checked={frequency === f}
                onChange={() => setFrequency(f)}
              />
              <span>{FREQUENCY_LABELS[f]}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="cnd-fieldset">
          <legend>Delivery</legend>
          <label className="cnd-check">
            <input type="checkbox" checked={inApp} onChange={(e) => setInApp(e.target.checked)} />
            <span>In-app notifications</span>
          </label>
          <label className="cnd-check">
            <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} />
            <span>{native ? 'Push to this phone' : 'Browser push'}</span>
          </label>
          {push && !(sub?.channels || []).includes('push') ? (
            <p className="cnd-hint">
              Your {native ? 'phone' : 'browser'} will ask for permission when you save.
            </p>
          ) : null}
          <label className="cnd-check cnd-check--disabled">
            <input type="checkbox" disabled checked={false} readOnly />
            <span>Email digests (not available yet)</span>
          </label>
        </fieldset>

        {error ? (
          <p className="cnd-error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="cnd-hint" role="status">
            {notice}
          </p>
        ) : null}

        {confirmUnfollow ? (
          <div className="cnd-popover-actions">
            <span className="cnd-confirm-text">Unfollow {cityName}?</span>
            <button
              type="button"
              className="cnd-text-btn"
              onClick={() => setConfirmUnfollow(false)}
              disabled={busy}
            >
              Keep
            </button>
            <button
              type="button"
              className="cnd-text-btn cnd-text-btn--danger"
              onClick={doUnfollow}
              disabled={busy}
            >
              Unfollow
            </button>
          </div>
        ) : (
          <div className="cnd-popover-actions">
            {sub ? (
              <>
                <button
                  type="button"
                  className="cnd-text-btn cnd-text-btn--danger"
                  onClick={() => setConfirmUnfollow(true)}
                  disabled={busy}
                >
                  Unfollow
                </button>
                <button
                  type="button"
                  className="cnd-text-btn"
                  onClick={(e) => submit(e, !sub.enabled)}
                  disabled={busy}
                >
                  {sub.enabled ? 'Pause' : 'Resume'}
                </button>
              </>
            ) : null}
            <span className="cnd-spacer" />
            <button type="button" className="cnd-text-btn" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="cnd-primary-btn" disabled={busy}>
              {busy ? 'Saving…' : sub ? 'Save' : 'Follow'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
