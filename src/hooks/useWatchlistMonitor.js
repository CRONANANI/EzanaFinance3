'use client';

/**
 * Data hooks for the Watchlist Market Monitor (Nov 2026). All read existing
 * routes; nothing here is sample data.
 *   useQuotes(symbols)          /api/market/batch-quotes, every 60s while visible
 *   useSparklines(symbols)      /api/market-data/stock-candles (1M daily closes)
 *   usePoliticians(ids)         /api/watchlist/politicians (members + latest trades)
 *   useInstitutions(ticker)     /api/watchlist/institutions (latest 13F holders)
 *   useWatchlistAlerts()        user_notifications of type 'watchlist'
 *   useSmartWatchlists(fetcher) /api/watchlists/smart (rules + latest auto-adds)
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase-browser';
import { useAuth } from '@/components/AuthProvider';

const keyOf = (list) => [...new Set((list || []).filter(Boolean))].sort().join(',');

export function useQuotes(symbols) {
  const key = keyOf(symbols);
  const [state, setState] = useState({ quotes: {}, loading: false, updatedAt: null });
  useEffect(() => {
    if (!key) {
      setState({ quotes: {}, loading: false, updatedAt: null });
      return undefined;
    }
    let cancelled = false;
    const load = () => {
      setState((s) => ({ ...s, loading: Object.keys(s.quotes).length === 0 }));
      fetch(`/api/market/batch-quotes?symbols=${encodeURIComponent(key)}`, {
        credentials: 'include',
      })
        .then((r) => (r.ok ? r.json() : { quotes: {} }))
        .then((d) => {
          if (cancelled) return;
          const quotes = {};
          for (const [sym, q] of Object.entries(d.quotes || {})) {
            const price = Number(q?.price);
            const pct = Number(q?.changePercent ?? q?.changesPercentage);
            const chg = q?.change == null ? NaN : Number(q.change);
            quotes[sym.toUpperCase()] = {
              price: Number.isFinite(price) && price > 0 ? price : null,
              changePct: Number.isFinite(pct) ? pct : null,
              change: Number.isFinite(chg) ? chg : null,
            };
          }
          setState({ quotes, loading: false, updatedAt: Date.now() });
        })
        .catch(() => {
          if (!cancelled) setState((s) => ({ ...s, loading: false }));
        });
    };
    load();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 60_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [key]);
  return state;
}

/* Sparklines change slowly: one module-level cache per page session.
   Dec 2026: only real answers are cached. A rate-limited or failed response
   used to be stored as an empty series for the whole session, so one busy
   minute left every sparkline blank until a full reload. The requests also
   start after the selected asset's chart has had its turn and run two at a
   time, so they do not compete with the chart for the same quota. */
const SPARK_CACHE = new Map();
const SPARK_START_DELAY_MS = 1200;
const SPARK_RETRY_MS = 15_000;

export function useSparklines(symbols) {
  const key = keyOf(symbols);
  const [map, setMap] = useState({});
  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    const timers = [];
    const list = key.split(',');
    const fromCache = {};
    for (const s of list) if (SPARK_CACHE.has(s)) fromCache[s] = SPARK_CACHE.get(s);
    setMap(fromCache);

    const fetchOne = async (sym) => {
      try {
        const r = await fetch(
          `/api/market-data/stock-candles?symbol=${encodeURIComponent(sym)}&range=1M`,
          { credentials: 'include' },
        );
        const d = r.ok ? await r.json() : null;
        if (!d || d.rateLimited || (d.error && !d.candles?.length)) return 'retry';
        const closes = (d.candles || [])
          .map((c) => Number(c.price ?? c.close))
          .filter((v) => Number.isFinite(v));
        SPARK_CACHE.set(sym, closes.slice(-24));
        return 'ok';
      } catch {
        return 'retry';
      }
    };

    const runQueue = (todo, allowRetry) => {
      let i = 0;
      const retry = [];
      const worker = async () => {
        while (i < todo.length && !cancelled) {
          const sym = todo[i++];
          // eslint-disable-next-line no-await-in-loop
          const out = await fetchOne(sym);
          if (cancelled) return;
          if (out === 'ok') setMap((m) => ({ ...m, [sym]: SPARK_CACHE.get(sym) }));
          else retry.push(sym);
        }
      };
      Promise.all([worker(), worker()]).then(() => {
        if (!cancelled && allowRetry && retry.length) {
          timers.push(setTimeout(() => runQueue(retry, false), SPARK_RETRY_MS));
        }
      });
    };

    const todo = list.filter((s) => !SPARK_CACHE.has(s));
    if (todo.length) timers.push(setTimeout(() => runQueue(todo, true), SPARK_START_DELAY_MS));
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [key]);
  return map;
}

export function usePoliticians(ids) {
  const key = keyOf(ids);
  const [state, setState] = useState({ byId: {}, loading: false });
  useEffect(() => {
    if (!key) {
      setState({ byId: {}, loading: false });
      return undefined;
    }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    fetch(`/api/watchlist/politicians?ids=${encodeURIComponent(key)}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { politicians: [] }))
      .then((d) => {
        if (cancelled) return;
        setState({
          byId: Object.fromEntries((d.politicians || []).map((p) => [p.id, p])),
          loading: false,
        });
      })
      .catch(() => {
        if (!cancelled) setState({ byId: {}, loading: false });
      });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return state;
}

export function useInstitutions(ticker) {
  const [state, setState] = useState({ status: 'idle', holders: [], total: 0, period: null });
  useEffect(() => {
    if (!ticker) {
      setState({ status: 'idle', holders: [], total: 0, period: null });
      return undefined;
    }
    let cancelled = false;
    setState((s) => ({ ...s, status: 'loading' }));
    fetch(`/api/watchlist/institutions?ticker=${encodeURIComponent(ticker)}`, {
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return;
        if (!d) setState({ status: 'error', holders: [], total: 0, period: null });
        else
          setState({
            status: 'ready',
            holders: d.holders || [],
            total: d.total || 0,
            period: d.period,
          });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', holders: [], total: 0, period: null });
      });
    return () => {
      cancelled = true;
    };
  }, [ticker]);
  return state;
}

export function useWatchlistAlerts(limit = 3) {
  const { user } = useAuth();
  const [state, setState] = useState({ status: 'loading', items: [], unread: [] });
  const load = useCallback(async () => {
    if (!user?.id) {
      setState({ status: 'ready', items: [], unread: [] });
      return;
    }
    const latest = (cols) =>
      supabase
        .from('user_notifications')
        .select(cols)
        .eq('user_id', user.id)
        .eq('type', 'watchlist')
        .order('created_at', { ascending: false })
        .limit(limit);
    const unreadOf = (cols) =>
      supabase
        .from('user_notifications')
        .select(cols)
        .eq('user_id', user.id)
        .eq('type', 'watchlist')
        .eq('read', false)
        .order('created_at', { ascending: false })
        .limit(200);
    /* `tickers` scopes the pulse count to the active list. If the column is
       not there yet, fall back to the columns that always exist. */
    let [a, u] = await Promise.all([
      latest('id, title, content, created_at, read, tickers'),
      unreadOf('id, created_at, tickers'),
    ]);
    if (a.error || u.error) {
      [a, u] = await Promise.all([
        latest('id, title, content, created_at, read'),
        unreadOf('id, created_at'),
      ]);
    }
    setState({
      status: a.error ? 'error' : 'ready',
      items: a.data || [],
      unread: u.data || [],
    });
  }, [user?.id, limit]);
  useEffect(() => {
    load();
  }, [load]);
  return { ...state, reload: load };
}

/**
 * Smart watchlists: rules, recent auto-adds, and the actions. `authedFetch`
 * is the session fetch from useWatchlists (writes need the bearer token).
 */
export function useSmartWatchlists(authedFetch) {
  const [state, setState] = useState({
    status: 'loading',
    rules: [],
    events: [],
    weekCounts: {},
    error: null,
  });
  const fetcherRef = useRef(authedFetch);
  fetcherRef.current = authedFetch;

  const call = useCallback(async (url, options = {}) => {
    const f = fetcherRef.current || fetch;
    const res = await f(url, { credentials: 'include', ...options });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
    return body;
  }, []);

  const reload = useCallback(async () => {
    try {
      const d = await call('/api/watchlists/smart');
      setState({
        status: 'ready',
        rules: d.rules || [],
        events: d.events || [],
        weekCounts: d.weekCounts || {},
        error: null,
      });
    } catch (e) {
      setState((s) => ({ ...s, status: 'error', error: e.message }));
    }
  }, [call]);

  useEffect(() => {
    reload();
  }, [reload]);

  const actions = useMemo(
    () => ({
      create: (label, rule) =>
        call('/api/watchlists/smart', { method: 'POST', body: JSON.stringify({ label, rule }) }),
      update: (id, patch) =>
        call(`/api/watchlists/smart/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
      remove: (id) => call(`/api/watchlists/smart/${id}`, { method: 'DELETE' }),
      runNow: (id) => call(`/api/watchlists/smart/${id}/run`, { method: 'POST' }),
      preview: (rule) =>
        call('/api/watchlists/smart/preview', { method: 'POST', body: JSON.stringify({ rule }) }),
    }),
    [call],
  );

  return { ...state, reload, ...actions };
}
