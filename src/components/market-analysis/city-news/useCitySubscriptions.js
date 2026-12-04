'use client';

/**
 * The signed-in user's followed cities (Dec 4 2026), shared by the market-analysis city drawer
 * and Settings > Notifications. One fetch per page; changes go through
 * /api/market-analysis/city-subscriptions and update every mounted consumer.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';

let state = { status: 'idle', list: [], error: null, max: 25 };
const listeners = new Set();
const emit = (next) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
let inflight = null;

async function load(force = false) {
  if (inflight && !force) return inflight;
  if (!force && state.status === 'ready') return state;
  emit({ status: 'loading' });
  inflight = fetch('/api/market-analysis/city-subscriptions', {
    credentials: 'include',
    cache: 'no-store',
  })
    .then(async (r) => {
      const body = await r.json().catch(() => ({}));
      if (r.status === 401) return emit({ status: 'signed_out', list: [] });
      if (r.status === 503) return emit({ status: 'unavailable', list: [], error: body.error });
      if (!r.ok)
        return emit({ status: 'error', error: body.error || 'Could not load followed cities.' });
      return emit({
        status: 'ready',
        list: body.subscriptions || [],
        max: body.max || 25,
        error: null,
      });
    })
    .catch(() => emit({ status: 'error', error: 'Could not load followed cities.' }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useCitySubscriptions({ enabled = true } = {}) {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );

  useEffect(() => {
    if (enabled) load();
  }, [enabled]);

  const save = useCallback(async (payload) => {
    const r = await fetch('/api/market-analysis/city-subscriptions', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Could not save.');
    const sub = body.subscription;
    if (!sub?.city_id) throw new Error('Could not save.');
    emit({ status: 'ready', list: [...state.list.filter((s) => s.city_id !== sub.city_id), sub] });
    return sub;
  }, []);

  const remove = useCallback(async (cityId) => {
    const r = await fetch(
      `/api/market-analysis/city-subscriptions?city=${encodeURIComponent(cityId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
      },
    );
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Could not unfollow.');
    emit({ list: state.list.filter((s) => s.city_id !== cityId) });
  }, []);

  return { ...snap, save, remove, reload: () => load(true) };
}
