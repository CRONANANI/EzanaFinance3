'use client';

/**
 * Watchlist price chart (Dec 2026, Market Monitor wireframe rebuild).
 *
 * The selected asset's closes from /api/market-data/stock-candles, drawn as an
 * emerald area, with the S&P 500 (through SPY, its ETF) as a dotted grey
 * comparison line. The benchmark is rebased to the asset's first close in the
 * window, so both lines start at the same point and the gap between them is
 * relative performance, never two raw price axes. The legend prints each
 * series' own return over the window; the tooltip prints each series' real
 * close (the benchmark's actual SPY price, not the rebased value).
 *
 * Real data only: a failed or rate-limited request shows a compact message
 * with Retry, never invented prices. The benchmark fails quietly: without it
 * the chart is the asset alone and the legend says nothing about it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART } from '@/lib/chart-theme';
import { fmtSignedPct } from '@/lib/watchlist/watchlist-view';

export const BENCHMARK = { symbol: 'SPY', label: 'S&P 500' };

const CACHE = new Map(); // `${symbol}|${range}` -> { at, candles }
const TTL_MS = 5 * 60 * 1000;
const MAX_RETRIES = 3;

const dayKey = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const pct = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b ? ((a - b) / b) * 100 : null);
const usd = (v) =>
  Number.isFinite(v)
    ? `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'N/A';
const fullDate = (t) =>
  new Date(t * 1000).toLocaleDateString('en-US', {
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

function ChartTooltip({ active, payload, symbol, hasBench }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="wlc-tip">
      <span className="wlc-tip__date">{fullDate(d.t)}</span>
      <span className="wlc-tip__row">
        <span className="wlc-dot is-asset" aria-hidden="true" />
        <span className="wlc-tip__name">{symbol}</span>
        <span>{usd(d.price)}</span>
        {d.dayPct != null ? (
          <span className={`wlm-tone is-${d.dayPct > 0 ? 'up' : d.dayPct < 0 ? 'down' : 'flat'}`}>
            {fmtSignedPct(d.dayPct)}
          </span>
        ) : null}
      </span>
      {hasBench && Number.isFinite(d.benchClose) ? (
        <span className="wlc-tip__row">
          <span className="wlc-dot is-bench" aria-hidden="true" />
          <span className="wlc-tip__name">{BENCHMARK.label}</span>
          <span>{usd(d.benchClose)}</span>
          {d.benchDayPct != null ? (
            <span
              className={`wlm-tone is-${d.benchDayPct > 0 ? 'up' : d.benchDayPct < 0 ? 'down' : 'flat'}`}
            >
              {fmtSignedPct(d.benchDayPct)}
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

/**
 * symbol     the asset ticker (a stock, ETF, commodity or crypto pair)
 * label      what the legend calls it (display ticker)
 * range      the selected range (URL state)
 * ranges     the ranges offered
 * onRange    (range) => void
 * benchmark  false to leave the S&P 500 out (crypto, commodities)
 */
export function WatchlistChart({ symbol, label, range, ranges, onRange, benchmark = true }) {
  const [state, setState] = useState({ status: 'loading', candles: [], error: null });
  const [bench, setBench] = useState([]);
  const [nonce, setNonce] = useState(0);
  const abortRef = useRef(null);

  useEffect(() => {
    if (!symbol) return undefined;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setState((s) => ({ status: 'loading', candles: s.candles, error: null }));
    setBench([]);
    (async () => {
      try {
        const candles = await loadCandles(symbol, range, { signal: ctrl.signal });
        if (ctrl.signal.aborted) return;
        setState({ status: 'ready', candles, error: null });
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
        setState({ status: 'error', candles: [], error: e?.busy ? 'busy' : 'failed' });
      }
    })();
    return () => ctrl.abort();
  }, [symbol, range, benchmark, nonce]);

  const retry = useCallback(() => {
    CACHE.delete(`${symbol}|${range}`);
    setNonce((n) => n + 1);
  }, [symbol, range]);

  /* One row per asset close; the benchmark joins on the trading day. */
  const rows = useMemo(() => {
    const c = state.candles;
    if (!c.length) return [];
    const byDay = new Map(bench.map((b) => [dayKey(b.t), Number(b.price)]));
    const base = Number(c[0].price);
    let bench0 = null;
    let prevBench = null;
    return c.map((k, i) => {
      const price = Number(k.price);
      const benchClose = byDay.get(dayKey(k.t));
      if (bench0 == null && Number.isFinite(benchClose)) bench0 = benchClose;
      const row = {
        t: k.t,
        label: k.label,
        price,
        dayPct: i ? pct(price, Number(c[i - 1].price)) : null,
        benchClose: Number.isFinite(benchClose) ? benchClose : null,
        bench: Number.isFinite(benchClose) && bench0 ? (benchClose / bench0) * base : null,
        benchDayPct: Number.isFinite(benchClose) && prevBench ? pct(benchClose, prevBench) : null,
      };
      if (Number.isFinite(benchClose)) prevBench = benchClose;
      return row;
    });
  }, [state.candles, bench]);

  const hasBench = rows.some((r) => r.bench != null);
  const first = rows[0]?.price;
  const last = rows[rows.length - 1]?.price;
  const assetRet = pct(last, first);
  const benchRows = rows.filter((r) => r.benchClose != null);
  const benchRet = benchRows.length
    ? pct(benchRows[benchRows.length - 1].benchClose, benchRows[0].benchClose)
    : null;
  const up = assetRet == null || assetRet >= 0;
  const stroke = up ? 'var(--emerald)' : 'var(--negative)';
  const gradId = `wlc-grad-${String(symbol).replace(/[^a-zA-Z0-9]/g, '')}`;
  const values = rows.flatMap((r) => [r.price, r.bench]).filter(Number.isFinite);
  const lo = values.length ? Math.min(...values) : 0;
  const hi = values.length ? Math.max(...values) : 0;
  const pad = (hi - lo) * 0.06 || hi * 0.01 || 1;

  return (
    <div className="wlc">
      <div className="wlc-bar">
        {rows.length ? (
          <>
            <span className="wlc-legend">
              <span className="wlc-swatch is-asset" aria-hidden="true" />
              {label}
              <span className={`wlm-tone is-${up ? 'up' : 'down'}`}>{fmtSignedPct(assetRet)}</span>
              <span className="wlm-muted">({range})</span>
            </span>
            {hasBench ? (
              <>
                <span className="wlc-legend">
                  <span className="wlc-swatch is-bench" aria-hidden="true" />
                  {BENCHMARK.label}
                  <span className={`wlm-tone is-${benchRet >= 0 ? 'up' : 'down'}`}>
                    {fmtSignedPct(benchRet)}
                  </span>
                  <span className="wlm-muted">({range})</span>
                </span>
                <span className="wlc-note">
                  Benchmark (SPY) rebased to the asset&apos;s starting price
                </span>
              </>
            ) : null}
          </>
        ) : null}
        <span className="wlc-spacer" />
        <div className="wlc-ranges" role="group" aria-label="Chart range">
          {ranges.map((r) => (
            <button
              key={r}
              type="button"
              className={`wlc-range${r === range ? ' is-on' : ''}`}
              aria-pressed={r === range}
              onClick={() => onRange(r)}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="wlc-body">
        {state.status === 'loading' && !rows.length ? (
          <span className="wlm-skel wlc-skel" aria-hidden="true" />
        ) : null}
        {state.status === 'error' ? (
          <div className="wlc-state" role="status">
            <i className="bi bi-exclamation-triangle" aria-hidden="true" />
            <span>
              {state.error === 'busy'
                ? 'Market data is busy right now. We retried three times.'
                : `Price history for ${label} could not load.`}
            </span>
            <button
              data-native-button
              type="button"
              className="wlm-btn wlm-btn--outline wlm-btn--sm"
              onClick={retry}
            >
              <i className="bi bi-arrow-clockwise" aria-hidden="true" /> Retry
            </button>
          </div>
        ) : null}
        {state.status === 'ready' && !rows.length ? (
          <div className="wlc-state" role="status">
            <span>
              No price history for {label} in this range ({range}).
            </span>
          </div>
        ) : null}
        {rows.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={stroke} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={stroke} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke={CHART.gridStroke}
                strokeDasharray={CHART.gridDash}
              />
              <XAxis
                dataKey="label"
                tick={CHART.tick}
                tickMargin={CHART.xTickMargin}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={40}
              />
              <YAxis
                domain={[lo - pad, hi + pad]}
                tick={CHART.tick}
                tickMargin={CHART.yTickMargin}
                axisLine={false}
                tickLine={false}
                width={52}
                tickCount={6}
                tickFormatter={(v) =>
                  `$${Number(v).toLocaleString('en-US', {
                    maximumFractionDigits: hi < 10 ? 2 : 0,
                  })}`
                }
              />
              <Tooltip
                content={<ChartTooltip symbol={label} hasBench={hasBench} />}
                cursor={{ stroke: 'var(--text-muted)', strokeWidth: 1, strokeDasharray: '3 3' }}
              />
              <Area
                type="monotone"
                dataKey="price"
                stroke={stroke}
                strokeWidth={CHART.primaryStrokeWidth}
                fill={`url(#${gradId})`}
                dot={false}
                activeDot={{ r: 4, fill: stroke, stroke: 'var(--bg-primary)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
              {hasBench ? (
                <Line
                  type="monotone"
                  dataKey="bench"
                  stroke={CHART.benchmarkStroke}
                  strokeWidth={1.25}
                  strokeDasharray={CHART.benchmarkDash}
                  dot={false}
                  activeDot={{
                    r: 4,
                    fill: CHART.benchmarkStroke,
                    stroke: 'var(--bg-primary)',
                    strokeWidth: 2,
                  }}
                  connectNulls
                  isAnimationActive={false}
                />
              ) : null}
            </ComposedChart>
          </ResponsiveContainer>
        ) : null}
      </div>
    </div>
  );
}

export default WatchlistChart;
