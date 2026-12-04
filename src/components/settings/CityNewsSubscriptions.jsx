'use client';

/**
 * Settings > Notifications: City News (Dec 4 2026). The user's followed cities with their
 * frequency, topics, delivery channels and status, plus Manage (opens the city drawer) and
 * Unfollow. Explicit follows are independent of the inferred interest profile.
 */
import { useState } from 'react';
import Link from 'next/link';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { useCitySubscriptions } from '@/components/market-analysis/city-news/useCitySubscriptions';
import {
  FREQUENCY_LABELS,
  SUBSCRIPTION_FREQUENCIES,
  TOPIC_OPTION_LABELS,
  cityLabel,
} from '@/lib/city-news/subscriptions';

const FREQ_OPTIONS = SUBSCRIPTION_FREQUENCIES.map((f) => ({
  value: f,
  label: FREQUENCY_LABELS[f],
}));

function Row({ sub, save, remove }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const name = cityLabel(sub.city_id);
  const update = async (patch) => {
    setBusy(true);
    setError(null);
    try {
      await save({
        cityId: sub.city_id,
        topics: sub.topics,
        frequency: sub.frequency,
        channels: sub.channels,
        enabled: sub.enabled,
        ...patch,
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const topics = sub.topics.includes('all')
    ? 'All relevant topics'
    : sub.topics.map((t) => TOPIC_OPTION_LABELS[t]).join(', ');
  const channels = sub.channels.map((c) => (c === 'push' ? 'Push' : 'In-app')).join(' and ');
  return (
    <div
      className="settings-toggle-row"
      style={{
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: '0.5rem',
      }}
    >
      <div className="settings-toggle-info" style={{ minWidth: 0, flex: '1 1 220px' }}>
        <span className="settings-toggle-label">
          {name}
          {!sub.enabled ? (
            <span style={{ color: 'var(--text-faint)', fontWeight: 500 }}> · Paused</span>
          ) : null}
        </span>
        <span className="settings-toggle-desc">
          {topics} · {channels}
        </span>
        {error ? (
          <span className="settings-toggle-desc" style={{ color: 'var(--negative)' }}>
            {error}
          </span>
        ) : null}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <EzDropdown
          label={`${name} frequency`}
          options={FREQ_OPTIONS}
          value={sub.frequency}
          onChange={(v) => update({ frequency: v })}
        />
        <button
          type="button"
          className="settings-text-btn"
          disabled={busy}
          onClick={() => update({ enabled: !sub.enabled })}
        >
          {sub.enabled ? 'Pause' : 'Resume'}
        </button>
        <Link className="settings-text-btn" href={`/market-analysis?city=${sub.city_id}`}>
          Manage
        </Link>
        {confirm ? (
          <>
            <button
              type="button"
              className="settings-text-btn"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              Keep
            </button>
            <button
              type="button"
              className="settings-text-btn settings-text-btn--danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await remove(sub.city_id);
                } catch (e) {
                  setError(e.message);
                  setBusy(false);
                }
              }}
            >
              Unfollow {name}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="settings-text-btn settings-text-btn--danger"
            disabled={busy}
            onClick={() => setConfirm(true)}
          >
            Unfollow
          </button>
        )}
      </div>
    </div>
  );
}

export function CityNewsSubscriptions() {
  const subs = useCitySubscriptions();
  return (
    <div
      style={{
        marginTop: '1.25rem',
        paddingTop: '1.25rem',
        borderTop: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <h3 className="settings-section-title">
        <i className="bi bi-geo-alt" /> City news
      </h3>
      <p className="settings-toggle-desc" style={{ marginBottom: '0.75rem' }}>
        Financial centres you follow from the Global Market Analysis map. Follow a city from its
        news drawer; these alerts do not depend on your activity-based interests.
      </p>
      {subs.status === 'loading' || subs.status === 'idle' ? (
        <p className="settings-toggle-desc">Loading followed cities…</p>
      ) : subs.status === 'unavailable' ? (
        <p className="settings-toggle-desc">City subscriptions are not available yet.</p>
      ) : subs.status === 'error' ? (
        <p className="settings-toggle-desc">
          {subs.error}{' '}
          <button type="button" className="settings-text-btn" onClick={subs.reload}>
            Retry
          </button>
        </p>
      ) : subs.list.length ? (
        subs.list.map((s) => <Row key={s.city_id} sub={s} save={subs.save} remove={subs.remove} />)
      ) : (
        <p className="settings-toggle-desc">
          You are not following any cities.{' '}
          <Link href="/market-analysis" style={{ color: 'var(--emerald-text)' }}>
            Open the map
          </Link>
        </p>
      )}
    </div>
  );
}
