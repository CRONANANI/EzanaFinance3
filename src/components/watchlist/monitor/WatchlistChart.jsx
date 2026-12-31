'use client';

/**
 * The selected asset's chart (Dec 27 2026), drawn by the Home page's shared chart. With `symbols`
 * (Dec 31 2026) it draws a whole list as one equal-weight line instead (basketCandles).
 *
 * Closes come from /api/market-data/stock-candles. The asset and the S&P 500 (through SPY, its
 * ETF) are both shown as percent from the first close of the window, so they are compared from
 * one starting point and never on raw prices. The tooltip prints the real close behind each
 * percentage (the benchmark's is SPY's own price, labelled as SPY).
 *
 * Real data only: a failed or rate-limited request shows a compact message with Retry, never
 * invented prices. The benchmark fails quietly: without it the chart is the asset alone.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionButton } from '@/components/ds';
import { InfoTip, k } from '@/components/dashboard/kit';
import { PortfolioComparisonChart } from '@/components/home/PortfolioComparisonChart';
import { SeriesLegend } from '@/components/charts/SeriesLegend';
import { indexColor } from '@/lib/home/comparison-rows';
import {
  assetChartRows,
  basketCandles,
  fmtSignedPct,
  fmtUSD,
} from '@/lib/watchlist/watchlist-view';

export const BENCHMARK = { symbol: 'SPY', label: 'S&P 500' };

const CACHE = new Map(); // `${symbol}|${range}` -> { at, candles }
const TTL_MS = 5 * 60 * 1000;
const MAX_RETRIES = 3;

const last = (rows, key) => {
  for (let i = rows.length - 1; i >= 0; i -= 1)
    if (Number.isFinite(rows[i][key])) return rows[i][key];
  return null;
};
const fullDate = (at) =>
  new Date(Number(at) * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** Candles with the route's rate-limit retry (Retry-After, at most three tries). */
async function loadCandles(symbol, range, { signal, attempt = 0 } = {}) {
  const key = `${symbol}|${range}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.candles;
  const res = await fetch(
    `/api/market-data/stock-candles?symbol=${encodeURIComponent(symbol)}&range=${range}`,
    { credentials: 'include', signal },
  );
  const data = await res.json().catch(() => ({}));
  const limited = res.status === 429 || data?.rateLimited === true;
  if (limited) {
    if (attempt >= MAX_RETRIES) throw Object.assign(new Error('busy'), { busy: true });
    const secs = Math.min(Math.max(Number(res.headers.get('Retry-After')) || 5, 2), 20);
    await new Promise((resolve, reject) => {
      const t = setTimeout(resolve, secs * 1000);
      signal?.addEventListener('abort', () => {
        clearTimeout(t);
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      });
    });
    return loadCandles(symbol, range, { signal, attempt: attempt + 1 });
  }
  if (!res.ok || (data?.error && !data?.candles?.length)) {
    throw new Error(data?.error || `Request failed (HTTP ${res.status})`);
  }
  const candles = (data.candles || []).filter((c) => Number.isFinite(Number(c.price)));
  if (candles.length) CACHE.set(key, { at: Date.now(), candles });
  return candles;
}

/* Lists are read a few assets at a time, so one list does not use up the price feed. */
const AT_ONCE = 4;

/** Every asset's candles; one that fails is left out, and none at all is an error. */
async function loadBasket(symbols, range, signal) {
  const out = new Map();
  const queue = [...symbols];
  let error = null;
  const worker = async () => {
    while (queue.length) {
      if (signal.aborted) return;
      const symbol = queue.shift();
      try {
        // eslint-disable-next-line no-await-in-loop -- each worker takes one asset at a time
        const candles = await loadCandles(symbol, range, { signal });
        if (candles.length) out.set(symbol, candles);
      } catch (e) {
        if (e?.name === 'AbortError') return;
        error = e;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (!out.size && error) throw error;
  return [...out.values()];
}

/**
 * symbol     the asset ticker (a stock, ETF, commodity or crypto pair)
 * symbols    instead of symbol: the assets of a list, drawn as one line
 * label      what the legend calls it (display ticker, or the list's name)
 * range      the selected range (URL state)
 * ranges     the ranges offered
 * onRange    (range) => void
 * benchmark  false to leave the S&P 500 out (crypto, commodities)
 */
export function WatchlistChart({
  symbol,
  symbols,
  label,
  range,
  ranges,
  onRange,
  benchmark = true,
}) {
  /* One string, so the same assets in a new array do not load again. */
  const basket = symbols ? symbols.join(',') : null;
  const [state, setState] = useState({ status: 'loading', candles: [], error: null, count: 0 });
  const [bench, setBench] = useState([]);
  const [showBench, setShowBench] = useState(true);
  const [nonce, setNonce] = useState(0);
  const abortRef = useRef(null);

  useEffect(() => {
    if (!symbol && !basket) return undefined;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setState((s) => ({ ...s, status: 'loading', error: null }));
    setBench([]);
    (async () => {
      try {
        if (basket) {
          /* The benchmark comes first here: the list keeps to its trading days. */
          const b = benchmark
            ? await loadCandles(BENCHMARK.symbol, range, { signal: ctrl.signal }).catch(() => [])
            : [];
          const series = await loadBasket(basket.split(','), range, ctrl.signal);
          if (ctrl.signal.aborted) return;
          setState({
            status: 'ready',
            candles: basketCandles(series, b),
            error: null,
            count: series.length,
          });
          setBench(b);
          return;
        }
        const candles = await loadCandles(symbol, range, { signal: ctrl.signal });
        if (ctrl.signal.aborted) return;
        setState({ status: 'ready', candles, error: null, count: 1 });
        /* The benchmark goes second, so it never delays the asset's own line. */
        if (benchmark && symbol !== BENCHMARK.symbol && candles.length) {
          try {
            const b = await loadCandles(BENCHMARK.symbol, range, { signal: ctrl.signal });
            if (!ctrl.signal.aborted) setBench(b);
          } catch {
            /* quiet: the chart shows the asset alone */
          }
        }
      } catch (e) {
        if (e?.name === 'AbortError' || ctrl.signal.aborted) return;
        setState({ status: 'error', candles: [], error: e?.busy ? 'busy' : 'failed', count: 0 });
      }
    })();
    return () => ctrl.abort();
  }, [symbol, basket, range, benchmark, nonce]);

  const retry = useCallback(() => {
    CACHE.delete(`${symbol}|${range}`);
    setNonce((n) => n + 1);
  }, [symbol, range]);

  const rows = useMemo(() => assetChartRows(state.candles, bench), [state.candles, bench]);
  const labels = useMemo(() => new Map(rows.map((r) => [r.at, r.label])), [rows]);
  const assetPct = last(rows, 'asset');
  const benchPct = last(rows, 'bench');
  const hasBench = benchPct != null;

  const items = [
    { key: 'asset', label, color: 'var(--emerald)', pct: assetPct, on: rows.length > 0 },
    ...(hasBench
      ? [
          {
            key: 'bench',
            label: BENCHMARK.label,
            color: indexColor('S&P 500'),
            pct: benchPct,
            on: showBench,
          },
        ]
      : []),
  ].map((x) => ({ ...x, pctText: fmtSignedPct(x.pct), disabled: x.pct == null }));

  if (state.status === 'error') {
    return (
      <div className={`${k.state} wlm-chart-state`} role="status">
        <i className="bi bi-exclamation-triangle" aria-hidden="true" />
        <span>
          {state.error === 'busy'
            ? 'Market data is busy right now. We retried three times.'
            : `Price history for ${label} could not load.`}
        </span>
        <ActionButton size="sm" icon="bi-arrow-clockwise" onClick={retry}>
          Retry
        </ActionButton>
      </div>
    );
  }

  return (
    <div className="wlm-chart">
      <div className="wlm-chart__legend">
        <SeriesLegend
          items={items}
          onToggle={(key) => key === 'bench' && setShowBench((v) => !v)}
        />
        {hasBench ? (
          <InfoTip
            label="the benchmark"
            text="Both lines start at 0% on the first close of the range, so the gap between them is relative performance. The S&P 500 is tracked through SPY, its ETF."
          />
        ) : null}
      </div>
      <PortfolioComparisonChart
        data={rows}
        series={items
          .filter((x) => x.on)
          .map((x) => ({ key: x.key, label: x.label, color: x.color, lead: x.key === 'asset' }))}
        timeframe={range}
        ranges={ranges}
        onTimeframeChange={onRange}
        showCustom={false}
        showChip={false}
        formatTick={(at) => labels.get(at) || ''}
        formatDate={(at) => (range === '1D' ? labels.get(at) || '' : fullDate(at))}
        detail={(row, key) =>
          key === 'bench'
            ? `SPY ${fmtUSD(row.benchClose)}`
            : basket
              ? `${state.count} ${state.count === 1 ? 'asset' : 'assets'}`
              : fmtUSD(row.price)
        }
        loading={state.status === 'loading' && !rows.length}
        summary={
          rows.length
            ? `${label} ${fmtSignedPct(assetPct)} over ${range}${hasBench ? `, against ${BENCHMARK.label} ${fmtSignedPct(benchPct)}` : ''}.`
            : undefined
        }
        emptyText={`No price history for ${label} in this range (${range}).`}
        height={300}
      />
      {basket && state.status === 'ready' && state.count && state.count < symbols.length ? (
        <p className={k.note}>
          Price history for {state.count} of {symbols.length} assets. The rest have none in this
          range.
        </p>
      ) : null}
    </div>
  );
}

export default WatchlistChart;
