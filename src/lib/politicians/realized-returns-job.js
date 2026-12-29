/**
 * The realized returns job (Nov 21 2026). SERVER ONLY. Run by
 * /api/cron/politician-realized-returns, hourly.
 *
 *   1. Read every listed purchase and sale (congress_trades) and match each purchase to the
 *      member's next sale of the same asset (realizedPairs).
 *   2. Price the realized trades not priced yet, newest purchases first, ticker by ticker,
 *      until the time budget runs out: one close series per ticker covers all its trades.
 *      Each is stored once in politician_realized_trades ('no_price' when no feed had the
 *      ticker; retried after a week).
 *   3. Rebuild politician_realized_returns for every Tracker period from the stored trades.
 *
 * Incremental by design: the first runs work through the backlog (about 3,700 tickers since
 * 2014); after that a run only prices the new realized trades.
 */
import { getAdminClient } from '@/lib/supabase';
import { getDailyOhlcv } from '@/lib/prices/daily-bars';
import { PERIODS } from './tracker-model';
import { realizedPairs, closeOnOrAfter, memberRealized, windowStartDays } from './realized-returns';

/* One definition for every trade: adjusted for splits, without dividends. A series that does not say how it
   is adjusted is not used, because an unseen split would look like a loss. */
const closesOf = async (ticker, from) => {
  const { bars, source, adjustment } = await getDailyOhlcv(ticker, from, undefined, {
    priceReturn: true,
  });
  return adjustment === 'splits' ? { candles: bars, source } : { candles: [], source: null };
};
const PAGE = 1000;
const CONCURRENCY = 8;
const RETRY_NO_PRICE_DAYS = 7;

async function readAll(admin, table, columns, build = (q) => q) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(admin.from(table).select(columns))
      .order(table === 'congress_trades' ? 'id' : 'purchase_id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export async function runRealizedReturnsJob({ budgetMs = 230_000, now = new Date() } = {}) {
  const started = Date.now();
  const admin = getAdminClient();
  if (!admin) throw new Error('no admin client');

  const trades = await readAll(
    admin,
    'congress_trades',
    'id, bioguide_id, type, transaction_date, disclosure_date, amount_min, amount_mid, ticker, asset_name',
    (q) => q.in('type', ['purchase', 'sale', 'sale_partial']).not('ticker', 'is', null),
  );
  const pairs = realizedPairs(trades).filter((p) => p.id != null && p.bioguide);

  const stored = await readAll(
    admin,
    'politician_realized_trades',
    'purchase_id, sell_date, status, priced_at',
  );
  /* A trade's id is a UUID (docs/security/sql/14_POLITICIAN_RETURNS.md). Read as a number, it was NaN for
     every trade, and no write was accepted. */
  const have = new Map(stored.map((r) => [String(r.purchase_id), r]));
  const retryBefore = new Date(now.getTime() - RETRY_NO_PRICE_DAYS * 86400000).toISOString();
  const pending = pairs.filter((p) => {
    const r = have.get(String(p.id));
    if (!r) return true;
    if (String(r.sell_date).slice(0, 10) !== p.sellDate) return true;
    return r.status === 'no_price' && String(r.priced_at) < retryBefore;
  });

  /* Ticker by ticker, the ticker with the newest pending purchase first. */
  const byTicker = new Map();
  for (const p of pending) {
    if (!byTicker.has(p.ticker)) byTicker.set(p.ticker, []);
    byTicker.get(p.ticker).push(p);
  }
  const queue = [...byTicker.entries()].sort((a, b) => {
    const na = a[1].reduce((m, p) => (p.buyDate > m ? p.buyDate : m), '');
    const nb = b[1].reduce((m, p) => (p.buyDate > m ? p.buyDate : m), '');
    return na < nb ? 1 : na > nb ? -1 : 0;
  });

  /* The market over the same days. Without it a trade has no comparison, and still has its return. */
  let market = [];
  if (pending.length) {
    const first = pending.reduce((m, p) => (p.buyDate < m ? p.buyDate : m), pending[0].buyDate);
    market = (await closesOf('SPY', first).catch(() => null))?.candles || [];
  }

  let pricedTickers = 0;
  let storedRows = 0;
  let rowsOut = [];
  /* Stored as they come, so a run that is cut off keeps its work and the next one goes on from there. */
  let saving = Promise.resolve();
  const save = (all = false) => {
    if (!rowsOut.length || (!all && rowsOut.length < 200)) return saving;
    const batch = rowsOut;
    rowsOut = [];
    saving = saving.then(async () => {
      const { error } = await admin
        .from('politician_realized_trades')
        .upsert(batch, { onConflict: 'purchase_id' });
      if (error) throw new Error(`upsert trades: ${error.message}`);
      storedRows += batch.length;
    });
    return saving;
  };
  const worker = async () => {
    while (queue.length && Date.now() - started < budgetMs) {
      const [ticker, list] = queue.shift();
      const first = list.reduce((m, p) => (p.buyDate < m ? p.buyDate : m), list[0].buyDate);
      let candles = [];
      let source = null;
      try {
        const bars = await closesOf(ticker, first);
        candles = bars.candles || [];
        source = bars.source || null;
      } catch {
        candles = [];
      }
      pricedTickers += 1;
      for (const p of list) {
        const b = candles.length ? closeOnOrAfter(candles, p.buyDate) : null;
        const s = candles.length ? closeOnOrAfter(candles, p.sellDate) : null;
        const ok = b && s && b.close > 0 && s.close > 0;
        const mb = ok && market.length ? closeOnOrAfter(market, b.date) : null;
        const ms = ok && market.length ? closeOnOrAfter(market, s.date) : null;
        rowsOut.push({
          purchase_id: p.id,
          bioguide_id: p.bioguide,
          ticker,
          buy_date: p.buyDate,
          sell_date: p.sellDate,
          weight: p.weight,
          buy_close: ok ? b.close : null,
          sell_close: ok ? s.close : null,
          pct: ok ? (s.close / b.close - 1) * 100 : null,
          status: ok ? 'ok' : 'no_price',
          buy_disclosed: p.buyDisclosed,
          sell_disclosed: p.sellDisclosed,
          benchmark_pct: mb && ms ? (ms.close / mb.close - 1) * 100 : null,
          price_source: ok ? source : null,
          priced_at: new Date().toISOString(),
        });
      }
      await save();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  await save(true);

  /* Rebuild the per-period figures from every priced realized trade. */
  const priced = await readAll(
    admin,
    'politician_realized_trades',
    'purchase_id, bioguide_id, ticker, buy_date, sell_date, weight, pct, status, benchmark_pct',
  );
  /* Only what is still a match: an amended filing can remove a trade or move its sale. */
  const current = new Map(pairs.map((p) => [String(p.id), p.sellDate]));
  const live = priced.filter(
    (r) => current.get(String(r.purchase_id)) === String(r.sell_date).slice(0, 10),
  );
  const unpriced = live.filter((r) => r.status !== 'ok');
  const rows = live
    .filter((r) => r.status === 'ok')
    .map((r) => ({
      bioguide: r.bioguide_id,
      ticker: r.ticker,
      buyDate: String(r.buy_date).slice(0, 10),
      sellDate: String(r.sell_date).slice(0, 10),
      weight: Number(r.weight) || 1001,
      pct: Number(r.pct),
      benchmark: r.benchmark_pct == null ? null : Number(r.benchmark_pct),
    }));
  const computedAt = new Date().toISOString();
  const summary = {};
  for (const period of PERIODS) {
    const from = windowStartDays(period.days, now);
    const inWindow = from ? rows.filter((r) => r.buyDate >= from) : rows;
    const byMember = memberRealized(inWindow);
    const missing = {};
    for (const r of unpriced)
      if (!from || String(r.buy_date).slice(0, 10) >= from)
        missing[r.bioguide_id] = (missing[r.bioguide_id] || 0) + 1;
    const upserts = Object.entries(byMember).map(([id, v]) => ({
      bioguide_id: id,
      period: period.value,
      pct: v.pct == null ? null : Math.round(v.pct * 100) / 100,
      trades: v.trades,
      wins: v.wins,
      amount: Math.round(v.amount),
      benchmark_pct: v.benchmark == null ? null : Math.round(v.benchmark * 100) / 100,
      benchmark_trades: v.benchmarkTrades,
      unpriced: missing[id] || 0,
      computed_at: computedAt,
    }));
    for (let i = 0; i < upserts.length; i += 500) {
      const { error } = await admin
        .from('politician_realized_returns')
        .upsert(upserts.slice(i, i + 500), { onConflict: 'bioguide_id,period' });
      if (error) throw new Error(`upsert ${period.value}: ${error.message}`);
    }
    /* New figures first, then what is no longer one, so a reader never finds the period empty. */
    const del = await admin
      .from('politician_realized_returns')
      .delete()
      .eq('period', period.value)
      .lt('computed_at', computedAt);
    if (del.error) throw new Error(`clear ${period.value}: ${del.error.message}`);
    summary[period.value] = upserts.length;
  }

  return {
    pairs: pairs.length,
    pending: pending.length,
    pricedTickers,
    tickersLeft: queue.length,
    stored: storedRows,
    unpriced: unpriced.length,
    members: summary,
    ms: Date.now() - started,
  };
}
