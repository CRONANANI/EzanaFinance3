import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getAuthUser, getAdminClient } from '@/lib/supabase';

import { replayTradesToValueSeries, clipPointsToRange } from '@/lib/portfolio-trade-replay';
import { fetchBatchedHistoricalPrices } from '@/lib/fmp-historical-batched';
import { fetchWithTimeout } from '@/lib/http/fetch-json';
import { rebaseBenchmark } from '@/lib/trading/mock-risk';
import { currentRun } from '@/lib/trading/mock-account-history';

export const dynamic = 'force-dynamic';

const RANGES = new Set(['1D', '1W', '7D', '1M', '3M', '6M', '1Y', '3Y', '5Y', '10Y', 'ALL']);
const DEFAULT_STARTING_CASH = 10000;
/* The S&P 500 line is drawn from this proxy's daily closes (never shown). */
const BENCHMARK_SYMBOL = 'SPY';

/**
 * SPY closes over the series' window, rebased so the first point equals the
 * portfolio's first value: [{ t, v }]. null when the fetch fails or has no
 * overlap, and the chart then draws the portfolio alone.
 */
async function benchmarkFor(points) {
  if (!Array.isArray(points) || points.length < 2) return null;
  try {
    const from = String(points[0].at).slice(0, 10);
    const to = new Date().toISOString().slice(0, 10);
    const closes = (await fetchBatchedHistoricalPrices([BENCHMARK_SYMBOL], from, to))?.[
      BENCHMARK_SYMBOL
    ];
    if (!closes) return null;
    const bench = Object.entries(closes).map(([day, close]) => ({
      at: `${day}T16:00:00.000Z`,
      value: close,
    }));
    const out = rebaseBenchmark(points, bench).map((p) => ({ t: p.at, v: p.value }));
    return out.length >= 2 ? out : null;
  } catch (err) {
    console.warn('[mock-value-series] benchmark fetch failed', err?.message);
    return null;
  }
}

/**
 * GET /api/portfolio/mock-value-series?range=1D|1W|7D|1M|3M|6M|1Y|3Y|5Y|10Y|ALL[&benchmark=1]
 *
 * Returns the user's mock portfolio value over time, sourced primarily from
 * `mock_trades`. `mock_portfolios.portfolio` is a hint for current value only.
 *
 * A custom window can be requested with `?from=<ISO>&to=<ISO>` — when both are
 * present the series is clipped to that explicit date range (the `range` param
 * is ignored). Used by the "Custom" date picker in the unified DateSelector.
 *
 * `&benchmark=1` adds `benchmark: [{ t, v }]`, the S&P 500 over the same
 * window rebased to the portfolio's first value (null when unavailable).
 */
export const GET = withApiGuard(
  async (request, user, context) => {
    try {
      const requestedRange = request.nextUrl.searchParams.get('range');
      const range = RANGES.has(requestedRange) ? requestedRange : 'ALL';
      const wantBenchmark = request.nextUrl.searchParams.get('benchmark') === '1';
      const reply = async (body) =>
        NextResponse.json({
          ...body,
          reconciled: run.reconciled,
          ...(wantBenchmark && body.points?.length >= 2
            ? { benchmark: await benchmarkFor(body.points) }
            : {}),
        });

      const { data: tradesRaw, error: tradesError } = await getAdminClient()
        .from('mock_trades')
        .select('ticker, quantity, price, trade_type, total_amount, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });

      if (tradesError) {
        console.error('[mock-value-series] mock_trades query failed', tradesError);
      }

      const allTrades = Array.isArray(tradesRaw) ? tradesRaw : [];

      const { data: portfolioRow } = await getAdminClient()
        .from('mock_portfolios')
        .select('portfolio, updated_at')
        .eq('user_id', user.id)
        .maybeSingle();

      const portfolio = portfolioRow?.portfolio || null;

      /* Dec 27, 2026: only the trades of the current run. A reset keeps the old trades, and
         replaying them drew the history of an account that no longer exists, from an assumed
         $10,000. A log that does not explain the account is replayed as before and flagged. */
      const run = currentRun({ trades: allTrades, portfolio });
      const { trades } = run;

      if (trades.length === 0 && !portfolio) {
        console.info('[mock-value-series] empty state, no trades, no portfolio', {
          user_id: user.id,
        });
        return NextResponse.json({
          range,
          points: [],
          source: 'no-portfolio',
        });
      }

      if (trades.length === 0 && portfolio) {
        const cash = Number(portfolio.cash) || DEFAULT_STARTING_CASH;
        const createdAt = portfolioRow.updated_at || new Date().toISOString();
        const startISO = new Date(createdAt).toISOString().slice(0, 10);
        const endISO = new Date().toISOString().slice(0, 10);
        console.info('[mock-value-series] flat line, has portfolio, no trades', {
          user_id: user.id,
          cash,
        });
        return reply({
          range,
          points: [
            { at: `${startISO}T16:00:00.000Z`, value: cash },
            { at: `${endISO}T16:00:00.000Z`, value: cash },
          ],
          source: 'no-trades',
          startedAt: createdAt,
        });
      }

      const currentPositions = derivePositionsFromTrades(trades);
      const currentPrices = await fetchCurrentPrices(Object.keys(currentPositions));

      const currentCash = run.reconciled
        ? Number(portfolio.cash) || 0
        : computeCashFromTrades(trades, DEFAULT_STARTING_CASH);
      const positionsValue = Object.entries(currentPositions).reduce((sum, [ticker, qty]) => {
        const px = Number(currentPrices[ticker] || 0);
        return sum + qty * px;
      }, 0);
      const currentValue = Math.max(0, currentCash + positionsValue);

      let effectiveCurrentValue = currentValue;
      let valueSource = 'derived-from-trades';
      if (positionsValue === 0 && Object.keys(currentPositions).length > 0 && portfolio) {
        const jsonbValue = computeCurrentValueFromJsonb(portfolio);
        if (jsonbValue > 0) {
          effectiveCurrentValue = jsonbValue;
          valueSource = 'jsonb-fallback';
        }
      }

      console.info('[mock-value-series] reconstructing', {
        user_id: user.id,
        trade_count: trades.length,
        open_position_count: Object.keys(currentPositions).length,
        current_cash: currentCash,
        positions_value: positionsValue,
        current_value: effectiveCurrentValue,
        value_source: valueSource,
      });

      const firstTradeAt = trades[0].created_at;
      const portfolioCreatedAt = portfolioRow?.updated_at || firstTradeAt;
      const anchorDate =
        new Date(firstTradeAt) < new Date(portfolioCreatedAt) ? firstTradeAt : portfolioCreatedAt;

      const replay = await replayTradesToValueSeries({
        trades,
        currentCash,
        currentValue: effectiveCurrentValue,
        portfolioCreatedAt: anchorDate,
        fetchHistoricalPrices: fetchBatchedHistoricalPrices,
      });

      // A custom window (?from=&to=) takes precedence over the preset `range`.
      const fromParam = request.nextUrl.searchParams.get('from');
      const toParam = request.nextUrl.searchParams.get('to');
      const fromMs = fromParam ? Date.parse(fromParam) : NaN;
      const toMs = toParam ? Date.parse(toParam) : NaN;
      const isCustom = Number.isFinite(fromMs) && Number.isFinite(toMs);

      const clipped = isCustom
        ? replay.points.filter((p) => {
            const t = new Date(p.at).getTime();
            return t >= fromMs && t <= toMs;
          })
        : clipPointsToRange(replay.points, range);

      const effectiveRange = isCustom ? 'CUSTOM' : range;

      if (clipped.length < 2 && replay.points.length >= 2) {
        return reply({
          range: 'ALL',
          requested_range: effectiveRange,
          points: replay.points,
          source: replay.source,
          startedAt: replay.startedAt,
          note: isCustom
            ? 'Not enough history in the selected window, showing all data since portfolio creation'
            : `Less than ${range} of history available, showing all data since portfolio creation`,
        });
      }

      return reply({
        range: effectiveRange,
        points: clipped,
        source: replay.source,
        startedAt: replay.startedAt,
      });
    } catch (e) {
      console.error('[mock-value-series] unexpected failure', {
        message: e?.message,
        stack: e?.stack,
      });
      return NextResponse.json({ error: e?.message ?? 'Unknown', points: [] }, { status: 500 });
    }
  },
  { requireAuth: true },
);

function derivePositionsFromTrades(trades) {
  const positions = {};
  for (const t of trades) {
    const qty = Number(t.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const ticker = String(t.ticker || '').toUpperCase();
    if (!ticker) continue;
    positions[ticker] = (positions[ticker] || 0) + (t.trade_type === 'buy' ? qty : -qty);
  }
  for (const ticker of Object.keys(positions)) {
    if (positions[ticker] <= 0) delete positions[ticker];
  }
  return positions;
}

function computeCashFromTrades(trades, startingCash) {
  let cash = startingCash;
  for (const t of trades) {
    const total = Number(t.total_amount ?? Number(t.quantity) * Number(t.price));
    if (!Number.isFinite(total)) continue;
    cash += t.trade_type === 'buy' ? -total : total;
  }
  return Math.max(0, cash);
}

/* Nov 29, 2026: batch-quote is not on every FMP plan (it answers 402 when it is
   not), while the single-symbol quote is. Try the batch first; when FMP refuses
   it, remember that for this instance and read the symbols one at a time
   (bounded concurrency), so the portfolio's value is always real prices. */
const BATCH_REFUSED_MS = 30 * 60 * 1000;
let batchRefusedUntil = 0;

function readQuotes(data, into) {
  for (const row of Array.isArray(data) ? data : []) {
    if (row?.symbol && row?.price != null && Number.isFinite(Number(row.price))) {
      into[String(row.symbol).toUpperCase()] = Number(row.price);
    }
  }
}

async function fetchQuotesOneByOne(tickers, apiKey) {
  const prices = {};
  const queue = tickers.slice(0, 60);
  const worker = async () => {
    while (queue.length) {
      const sym = queue.shift();
      try {
        const url = `https://financialmodelingprep.com/stable/quote?symbol=${encodeURIComponent(sym)}&apikey=${apiKey}`;
        const res = await fetchWithTimeout(url, { cache: 'no-store' }, 6000);
        if (res.ok) readQuotes(await res.json(), prices);
        else
          console.warn('[mock-value-series] FMP quote failed', { symbol: sym, status: res.status });
      } catch (err) {
        console.warn('[mock-value-series] FMP quote threw', { symbol: sym, message: err?.message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, queue.length) }, worker));
  return prices;
}

async function fetchCurrentPrices(tickers) {
  if (!tickers || tickers.length === 0) return {};

  const apiKey = process.env.FMP_API_KEY || '';
  if (!apiKey) {
    console.warn('[mock-value-series] FMP_API_KEY missing, cannot fetch current prices');
    return {};
  }

  if (Date.now() >= batchRefusedUntil) {
    try {
      const symbols = tickers.join(',');
      const url = `https://financialmodelingprep.com/stable/batch-quote?symbols=${encodeURIComponent(symbols)}&apikey=${apiKey}`;
      const res = await fetchWithTimeout(url, { cache: 'no-store' }, 8000);
      if (res.ok) {
        const prices = {};
        readQuotes(await res.json(), prices);
        return prices;
      }
      if (res.status === 402 || res.status === 403)
        batchRefusedUntil = Date.now() + BATCH_REFUSED_MS;
      else console.warn('[mock-value-series] FMP batch quote failed', { status: res.status });
    } catch (err) {
      console.warn('[mock-value-series] FMP batch quote threw', err?.message);
    }
  }
  return fetchQuotesOneByOne(tickers, apiKey);
}

function computeCurrentValueFromJsonb(portfolio) {
  if (!portfolio || typeof portfolio !== 'object') return 0;
  const cash = Number(portfolio.cash) || 0;
  const positions = portfolio.positions;
  if (!positions || typeof positions !== 'object') return Math.max(0, cash);

  let positionsValue = 0;
  const entries = Array.isArray(positions) ? positions : Object.values(positions);
  for (const p of entries) {
    const qty = Number(p?.shares ?? p?.qty ?? 0) || 0;
    const px = Number(p?.currentPrice ?? p?.lastPrice ?? p?.avgCost ?? 0) || 0;
    positionsValue += qty * px;
  }
  return Math.max(0, cash + positionsValue);
}
