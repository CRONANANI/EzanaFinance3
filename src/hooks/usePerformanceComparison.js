'use client';

/**
 * Data for the Dashboard's Portfolio performance chart: the member's own value history, the
 * benchmarks over the same dates, and a plain sentence when a comparison is not possible.
 * The maths is in src/lib/dashboard/performance.js.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase-browser';
import { fmtDate } from '@/lib/dashboard/derive';
import {
  BENCHMARKS,
  comparisonRows,
  dayMove,
  dayRows,
  ownHistory,
  periodCovering,
  rowsChange,
  startsLate,
} from '@/lib/dashboard/performance';

async function getJson(url, token) {
  const res = await fetch(url, {
    cache: 'no-store',
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Fetches `url`, keeping each answer so switching back to a range is instant. */
function useCached(url, { auth = false } = {}) {
  const [cache, setCache] = useState({});
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const has = Boolean(url && cache[url]);
  useEffect(() => {
    if (!url || has) return undefined;
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const token = auth
          ? (await supabase.auth.getSession())?.data?.session?.access_token || null
          : null;
        const data = await getJson(url, token);
        if (!cancelled) setCache((c) => ({ ...c, [url]: data }));
      } catch (e) {
        if (!cancelled) setError({ url, e });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, has, auth, attempt]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const failed = Boolean(url && error?.url === url);
  return {
    data: url ? cache[url] || null : null,
    failed,
    loading: Boolean(url) && !has && !failed,
    reload,
  };
}

/** @param {{ mode: 'mock'|'linked'|'none', range: string, custom: object|null, data: object, ready: boolean }} input */
export function usePerformanceComparison({ mode, range, custom, data, ready }) {
  const isDay = range === '1D';
  const isCustom = range === 'CUSTOM';
  const historyRange = isCustom ? 'ALL' : range;
  const historyUrl =
    isDay || mode === 'none'
      ? null
      : `/api/portfolio/${mode === 'mock' ? 'mock-value-series' : 'value-series'}?range=${historyRange}`;
  const history = useCached(historyUrl, { auth: true });
  const own = useMemo(() => ownHistory(history.data), [history.data]);

  /* The benchmarks cover the portfolio's own dates, so "ALL" on a young account does not
     come back as one point a month. */
  const from = isCustom ? custom?.start : range === 'ALL' ? own[0]?.at : null;
  const period = isCustom || range === 'ALL' ? periodCovering(from) : range;
  const waitForHistory = range === 'ALL' && history.loading;
  const index = useCached(
    isDay || waitForHistory ? null : `/api/market/index-history?period=${period}&granularity=daily`,
  );
  const quotes = useCached(
    isDay ? `/api/market/batch-quotes?symbols=${BENCHMARKS.map((b) => b.quote).join(',')}` : null,
  );

  /* Kept while another range loads, so the ranges beyond the history do not flicker. */
  const [startedAt, setStartedAt] = useState(null);
  const started = mode === 'mock' ? history.data?.startedAt : null;
  useEffect(() => {
    if (started) setStartedAt(started);
  }, [started]);

  const currentValue = data?.totals.currentValue;
  const holdings = data?.holdings;
  return useMemo(() => {
    const move = dayMove(holdings, currentValue);
    let rows = [];
    let change = null;
    let note = null;
    if (isDay) {
      const pct = {};
      for (const b of BENCHMARKS) {
        const q = quotes.data?.quotes?.[b.quote];
        const v = Number(q?.changePercent ?? undefined);
        if (Number.isFinite(v)) pct[b.key] = v;
      }
      rows = dayRows(ready ? move : null, pct);
      change = ready ? move : null;
      if (mode !== 'none' && ready && holdings?.length && !move)
        note = "Today's move needs a live quote for every holding, and one or more is missing.";
    } else {
      const indexSeries = {};
      for (const b of BENCHMARKS) {
        const list = index.data?.indices?.[b.key]?.series;
        indexSeries[b.key] = Array.isArray(list) ? list : [];
      }
      rows = comparisonRows({
        points: own,
        currentValue: ready ? currentValue : null,
        custom: isCustom ? custom : null,
        indexSeries,
      });
      change = rowsChange(rows);
      if (mode !== 'none' && history.data) {
        if (!own.length)
          note =
            history.data.reconciled === false
              ? 'Your trade log does not fully explain this portfolio, so its past value is not drawn.'
              : 'There is no recorded value history for this portfolio yet, so only the benchmarks are drawn.';
        else if (isCustom && !change) note = 'Your portfolio has no history in those dates.';
        else if (startsLate(range, own[0].at))
          note = `Your history starts ${fmtDate(own[0].at)}, so every line starts there.`;
      }
    }
    const benchLoading = isDay ? quotes.loading : waitForHistory || index.loading;
    const failed = history.failed || (isDay ? quotes.failed && !move : index.failed && !own.length);
    if (!failed && (isDay ? quotes.failed : index.failed))
      note = 'Benchmarks could not be loaded, so only your portfolio is drawn.';
    return {
      rows,
      change,
      note,
      startedAt,
      loading: (mode !== 'none' && !ready) || history.loading || benchLoading,
      error: failed,
      reload: () => {
        if (history.failed) history.reload();
        if (index.failed) index.reload();
        if (quotes.failed) quotes.reload();
      },
    };
  }, [
    holdings,
    currentValue,
    ready,
    isDay,
    isCustom,
    custom,
    range,
    mode,
    own,
    history,
    index,
    quotes,
    waitForHistory,
    startedAt,
  ]);
}
