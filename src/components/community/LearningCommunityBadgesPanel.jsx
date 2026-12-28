'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';
import {
  LEARNING_BADGE_TIER_STYLES,
  LEARNING_COMMUNITY_CATEGORY_ORDER,
} from '@/lib/learning-community-badges';

const TIER_LEGEND = [
  { name: 'Bronze', color: '#cd7f32' },
  { name: 'Silver', color: '#c0c0c0' },
  { name: 'Gold', color: 'var(--text-secondary)' },
  { name: 'Platinum', color: '#e5e4e2' },
  { name: 'Diamond', color: '#b9f2ff' },
];

export function LearningCommunityBadgesPanel() {
  const { user } = useAuth();
  const [categories, setCategories] = useState({});
  const [totalEarned, setTotalEarned] = useState(0);
  const [totalAvailable, setTotalAvailable] = useState(25);
  const [badgeFilter, setBadgeFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch('/api/learning/community-badges', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load');
      setCategories(data.categories || {});
      setTotalEarned(data.totalEarned ?? 0);
      setTotalAvailable(data.totalAvailable ?? 25);
    } catch (e) {
      setErr(e.message);
      setCategories({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      setCategories({});
      setTotalEarned(0);
      setTotalAvailable(25);
      return;
    }
    load();
  }, [user?.id, load]);

  if (!user?.id) {
    return (
      <div className="comm-lc-badges-page">
        <div className="db-card" style={{ padding: '2rem', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', margin: '0 0 1rem' }}>
            Sign in to see your course topic badges and progress.
          </p>
          <Link
            href="/auth/login"
            style={{
              display: 'inline-block',
              padding: '0.5rem 1.25rem',
              borderRadius: 10,
              background: '#10b981',
              color: '#fff',
              fontWeight: 700,
              fontSize: '0.8125rem',
              textDecoration: 'none',
            }}
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const filterTabs = [
    'All',
    ...LEARNING_COMMUNITY_CATEGORY_ORDER.filter((c) => categories[c]?.length),
  ];

  const visibleBadges =
    badgeFilter === 'All'
      ? LEARNING_COMMUNITY_CATEGORY_ORDER.flatMap((c) => categories[c] || [])
      : categories[badgeFilter] || [];

  const pct = totalAvailable ? Math.round((totalEarned / totalAvailable) * 100) : 0;

  return (
    <div className="comm-lc-badges-page">
      <div className="db-card" style={{ marginBottom: '1.25rem' }}>
        <div className="db-card-header">
          <div>
            <h3 style={{ margin: 0 }}>Course topic badges</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.6875rem', margin: '0.15rem 0 0' }}>
              Same tier style as partner achievements, earn by completing Learning Center tracks
            </p>
          </div>
          <Link
            href="/learning-center"
            style={{
              color: 'var(--emerald-text)',
              fontSize: '0.6875rem',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Learning Center →
          </Link>
        </div>
        <div style={{ padding: '1rem 0 1.25rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '0.75rem',
            }}
          >
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              {totalEarned} of {totalAvailable} earned
            </span>
            <span
              style={{ fontSize: '0.6875rem', fontWeight: 700, color: 'var(--text-secondary)' }}
            >
              {pct}%
            </span>
          </div>
          <div
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}
          >
            <div
              style={{
                flex: 1,
                height: 6,
                background: 'color-mix(in srgb, var(--text-primary) 9%, transparent)',
                borderRadius: 3,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${pct}%`,
                  background: 'var(--emerald)',
                  borderRadius: 3,
                  transition: 'width 0.5s ease',
                }}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            {TIER_LEGEND.map((t) => (
              <div
                key={t.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.375rem',
                  fontSize: 'var(--type-micro-size)',
                  color: 'var(--text-muted)',
                  fontWeight: 600,
                }}
              >
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: t.color }} />
                <span>{t.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="comm-lc-badges-filter-row">
        {filterTabs.map((cat) => (
          <button
            key={cat}
            type="button"
            aria-pressed={badgeFilter === cat}
            className={`comm-lc-badges-filter-tab ${badgeFilter === cat ? 'comm-lc-badges-filter-tab--active' : ''}`}
            onClick={() => setBadgeFilter(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {err && (
        <div className="db-card" style={{ padding: '1rem', marginBottom: '1rem' }}>
          <p style={{ color: 'var(--negative)', fontSize: '0.8125rem', margin: 0 }}>{err}</p>
          <button
            type="button"
            onClick={load}
            style={{
              marginTop: '0.5rem',
              color: 'var(--emerald-text)',
              fontWeight: 600,
              background: 'none',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="db-card" style={{ padding: '3rem', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>
            Loading badges…
          </p>
        </div>
      ) : (
        <div className="comm-lc-badges-grid">
          {visibleBadges.map((badge) => {
            const style = LEARNING_BADGE_TIER_STYLES[badge.tier] || LEARNING_BADGE_TIER_STYLES[1];
            return (
              <div
                key={badge.id}
                className="comm-lc-badge-card db-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  padding: '0.75rem 0',
                  opacity: badge.earned ? 1 : 0.7,
                  transition: 'all 0.2s',
                  margin: 0,
                }}
              >
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 14,
                    border: `2px solid ${badge.earned ? style.border : 'rgba(107,114,128,0.2)'}`,
                    background: badge.earned ? style.bg : 'rgba(107,114,128,0.04)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.25rem',
                    marginBottom: '0.75rem',
                  }}
                >
                  <i
                    className={`bi ${badge.badge_icon}`}
                    style={{ color: badge.earned ? badge.tier_color : 'var(--text-muted)' }}
                  />
                </div>
                <div
                  style={{
                    fontSize: 'var(--type-micro-size)',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.1em',
                    marginBottom: '0.25rem',
                    color: badge.earned ? badge.tier_color : 'var(--text-muted)',
                  }}
                >
                  {badge.tier_name}
                </div>
                <div
                  style={{
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    marginBottom: '0.25rem',
                  }}
                >
                  {badge.badge_name}
                </div>
                <div
                  style={{
                    fontSize: 'var(--type-micro-size)',
                    color: 'var(--text-muted)',
                    lineHeight: 1.4,
                    marginBottom: '0.375rem',
                  }}
                >
                  {badge.badge_description}
                </div>
                {badge.earned && badge.earnedAt ? (
                  <div style={{ fontSize: 'var(--type-micro-size)', color: 'var(--text-muted)' }}>
                    Earned {new Date(badge.earnedAt).toLocaleDateString()}
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: 'var(--type-micro-size)',
                      color: 'var(--text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      justifyContent: 'center',
                    }}
                  >
                    <i className="bi bi-lock-fill" /> Locked
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
