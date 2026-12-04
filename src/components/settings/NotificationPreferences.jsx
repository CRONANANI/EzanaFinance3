'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase-browser';
import { enableNativePush } from '@/lib/native-push-client';
import { useIsNativeApp } from '@/components/native/useIsNativeApp';
import { CityNewsSubscriptions } from './CityNewsSubscriptions';

const PREFS = [
  {
    key: 'earnings_alerts',
    label: 'Earnings Alerts',
    desc: 'Earnings beats/misses for your watchlist and portfolio tickers',
  },
  {
    key: 'macro_events',
    label: 'Macro Events',
    desc: 'Fed decisions, CPI, GDP, employment data releases',
  },
  {
    key: 'watchlist_movers',
    label: 'Watchlist Movers',
    desc: 'Significant price moves on tickers in your watchlists',
  },
  {
    key: 'portfolio_alerts',
    label: 'Portfolio Alerts',
    desc: 'News affecting your portfolio holdings',
  },
  {
    key: 'sector_shifts',
    label: 'Sector Shifts',
    desc: 'Sector rotation signals and sector-wide moves',
  },
  {
    key: 'congressional_trades',
    label: 'Congressional Trades',
    desc: 'New trade disclosures by Congress members',
  },
  {
    key: 'price_targets',
    label: 'Price Target Changes',
    desc: 'Analyst upgrades, downgrades, and price target revisions',
  },
  {
    key: 'breaking_news',
    label: 'Breaking News',
    desc: 'Critical market events (wars, crashes, emergency Fed actions)',
  },
  {
    key: 'city_news',
    label: 'City News',
    desc: 'Breaking news and digests for the financial centres you follow (manage them below)',
  },
  {
    key: 'message_notifications',
    label: 'Direct Messages',
    desc: 'Notifications when someone sends you a message',
  },
  {
    key: 'community_interactions',
    label: 'Community Interactions',
    desc: 'Likes, comments, and reposts on your posts',
  },
  {
    key: 'lobbying_alerts',
    label: 'Lobbying Disclosures',
    desc: 'New lobbying activity related to your followed politicians or tickers',
  },
  {
    key: 'patent_alerts',
    label: 'Patent Activity',
    desc: 'New patent filings from companies in your watchlist',
  },
  {
    key: 'learning_progress',
    label: 'Learning Milestones',
    desc: 'Course completions, badge unlocks, and XP awards',
  },
  {
    key: 'weekly_digest',
    label: 'Weekly Digest',
    desc: 'Sunday summary of what matters for your portfolio this week',
  },
];

const SEVERITY_OPTIONS = [
  { value: 'routine', label: 'All notifications (including minor)' },
  { value: 'noteworthy', label: 'Noteworthy and critical only' },
  { value: 'critical', label: 'Critical only (emergencies)' },
];

export function NotificationPreferences() {
  const [prefs, setPrefs] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from('user_interest_profiles')
        .select('notification_prefs')
        .eq('user_id', user.id)
        .maybeSingle();
      setPrefs(data?.notification_prefs || {});
      setLoading(false);
    })();
  }, []);

  const native = useIsNativeApp();
  const updatePref = async (key, value) => {
    /* In the apps, turning an alert on is the moment to ask for push. */
    if (value === true) enableNativePush();
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from('user_interest_profiles')
      .upsert({ user_id: user.id, notification_prefs: updated }, { onConflict: 'user_id' });
  };

  if (loading) return <p className="settings-toggle-desc">Loading preferences…</p>;

  return (
    <div
      className="settings-push-card settings-push-card--muted"
      style={{
        marginTop: '1.25rem',
        paddingTop: '1.25rem',
        borderTop: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <h3 className="settings-section-title">
        <i className="bi bi-sliders" /> In-app bell
      </h3>
      <p className="settings-toggle-desc" style={{ marginBottom: '0.75rem' }}>
        Choose which market signals can add items to your nav bell. Personalization uses your
        watchlist, mock portfolio, and recent activity.
      </p>

      <div className="settings-field" style={{ marginBottom: '0.75rem' }}>
        <label className="settings-label">Minimum severity</label>
        <select
          className="settings-input"
          value={prefs.min_severity || 'noteworthy'}
          onChange={(e) => updatePref('min_severity', e.target.value)}
        >
          {SEVERITY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {native ? (
        <div
          className="settings-toggle-row"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
        >
          <div className="settings-toggle-info">
            <span className="settings-toggle-label">Push to this phone</span>
            <span className="settings-toggle-desc">
              Send these alerts to your phone as notifications, at most 20 a day.
            </span>
          </div>
          <button
            type="button"
            className={`settings-switch ${prefs.mobile_push !== false ? 'on' : ''}`}
            onClick={() => updatePref('mobile_push', !(prefs.mobile_push !== false))}
            aria-label="Toggle push to this phone"
          />
        </div>
      ) : null}

      {PREFS.map((p) => (
        <div
          key={p.key}
          className="settings-toggle-row"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
        >
          <div className="settings-toggle-info">
            <span className="settings-toggle-label">{p.label}</span>
            <span className="settings-toggle-desc">{p.desc}</span>
          </div>
          <button
            type="button"
            className={`settings-switch ${prefs[p.key] !== false ? 'on' : ''}`}
            onClick={() => updatePref(p.key, !(prefs[p.key] !== false))}
            aria-label={`Toggle ${p.label}`}
          />
        </div>
      ))}

      <CityNewsSubscriptions />
    </div>
  );
}
