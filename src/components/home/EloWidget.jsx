'use client';

import { useEffect, useState, useCallback } from 'react';
import { TIER_LIST } from '@/lib/elo-tier-colors';
import { useEloLiveRefetch } from '@/hooks/useEloLiveRefetch';
import './elo-widget.css';

/* Names, floors, order and colours from the shared ladder and palette. */
const TIER_DISPLAY = Object.fromEntries(
  TIER_LIST.map((t) => [t.key, { label: t.label, color: t.base }]),
);
const TIER_THRESHOLDS = Object.fromEntries(TIER_LIST.map((t) => [t.key, t.min]));
const NEXT_TIER = Object.fromEntries(
  TIER_LIST.map((t, i) => [t.key, TIER_LIST[i + 1]?.key || null]),
);

export default function EloWidget() {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [flashKey, setFlashKey] = useState(0);

  const refetch = useCallback(() => {
    fetch('/api/elo/me')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        setState(data);
        setFlashKey((k) => k + 1);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  useEloLiveRefetch(refetch);

  if (loading) {
    return (
      <div className="db-card elo-widget elo-widget-loading">
        <div className="elo-widget-spinner" />
      </div>
    );
  }

  if (error || !state) {
    return null;
  }

  const elo = state.elo || {};
  const rating = elo.current_rating ?? 0;
  const tier = elo.tier || 'novice';
  const tierInfo = TIER_DISPLAY[tier] || TIER_DISPLAY.novice;
  const nextTier = NEXT_TIER[tier];
  const nextThreshold = nextTier ? TIER_THRESHOLDS[nextTier] : 10000;
  const currentThreshold = TIER_THRESHOLDS[tier];
  const progressPct = nextTier
    ? Math.max(
        0,
        Math.min(100, ((rating - currentThreshold) / (nextThreshold - currentThreshold)) * 100),
      )
    : 100;

  return (
    <div className="db-card elo-widget" data-dashboard-card>
      <div className="elo-widget-header">
        <div className="elo-widget-title-row">
          <h3>ELO Rating</h3>
          <span
            className="elo-widget-tier-pill"
            style={{ color: tierInfo.color, borderColor: `${tierInfo.color}40` }}
          >
            {tierInfo.label}
          </span>
        </div>
      </div>

      <div className="elo-widget-rating-block">
        <div
          key={flashKey}
          className="elo-widget-rating-num elo-flash"
          style={{ color: tierInfo.color }}
        >
          {rating.toLocaleString()}
        </div>
        <div className="elo-widget-rating-suffix">/ 10,000</div>
      </div>

      {nextTier && (
        <div className="elo-widget-progress">
          <div className="elo-widget-progress-bar-bg">
            <div
              className="elo-widget-progress-bar-fill"
              style={{
                width: `${progressPct}%`,
                background: `linear-gradient(90deg, ${tierInfo.color}, ${TIER_DISPLAY[nextTier].color})`,
              }}
            />
          </div>
          <div className="elo-widget-progress-meta">
            <span>
              {rating - currentThreshold} into {tierInfo.label}
            </span>
            <span>
              {nextThreshold - rating} to {TIER_DISPLAY[nextTier].label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
