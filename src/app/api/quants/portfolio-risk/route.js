import { NextResponse } from 'next/server';
import { requireFeature } from '@/lib/billing/feature-access';
import { withApiGuard, safeErrorResponse } from '@/lib/api-guard';
import { getAdminClient, getUserClient } from '@/lib/supabase';
import { getDailyBars } from '@/lib/prices/daily-bars';
import { MAX_PORTFOLIO_HOLDINGS, portfolioRisk, sectorExposure } from '@/lib/quants/risk';
import { FmpAPI } from '@/lib/services/fmp';
import { cleanTicker } from '@/lib/quants/strategy-spec';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

const NO_STORE = { headers: { 'Cache-Control': 'private, no-store' } };
const BENCHMARK = 'SPY';
/** About one trading year, plus a holiday margin. */
const LOOKBACK_DAYS = 380;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * GET /api/quants/portfolio-risk
 * Risk of the caller's mock portfolio (default) or, with ?source=connected, their
 * connected brokerage holdings, at today's weights replayed over about a year of daily
 * returns. A user can only ever see their own. Nothing is written.
 */
export const GET = withApiGuard(
  async (request, user) => {
    /* Nov 21: Quant Lab compute is an Advanced feature (plan registry).
       Reading and deleting your own saved work stays open on every plan. */
    const denied = await requireFeature(user, 'quant-lab');
    if (denied) return denied;
    try {
      /* Dec 6: ?source=connected reads the caller's brokerage holdings (plaid_holdings,
         filtered by their own user id, as GET /api/portfolio does). Default stays the mock
         portfolio, read through RLS. Holdings from the two sources are never combined. */
      const source =
        request.nextUrl.searchParams.get('source') === 'connected' ? 'connected' : 'mock';
      const all = [];
      let cash = 0;
      if (source === 'connected') {
        const { data: rows, error: hErr } = await getAdminClient()
          .from('plaid_holdings')
          .select('ticker_symbol, quantity, price_per_share, total_value, security_type')
          .eq('user_id', user.id);
        if (hErr)
          return safeErrorResponse(hErr, { context: 'quants/portfolio-risk connected read' });
        const byTicker = new Map();
        for (const h of rows || []) {
          const ticker = cleanTicker(h.ticker_symbol);
          const quantity = num(h.quantity);
          if (!ticker || !(quantity > 0)) continue;
          const prev = byTicker.get(ticker) || { ticker, quantity: 0, rough: 0 };
          prev.quantity += quantity;
          prev.rough += num(h.total_value) || quantity * num(h.price_per_share);
          byTicker.set(ticker, prev);
        }
        all.push(...byTicker.values());
      } else {
        const { data, error } = await getUserClient()
          .from('mock_portfolios')
          .select('portfolio')
          .eq('user_id', user.id)
          .maybeSingle();
        if (error) return safeErrorResponse(error, { context: 'quants/portfolio-risk read' });
        cash = num(data?.portfolio?.cash);
        const raw = data?.portfolio?.positions;
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          for (const [sym, p] of Object.entries(raw)) {
            const ticker = cleanTicker(p?.symbol || sym);
            const quantity = num(p?.qty);
            if (ticker && quantity > 0) {
              all.push({ ticker, quantity, rough: quantity * num(p?.currentPrice || p?.avgCost) });
            }
          }
        }
      }
      if (!all.length) return NextResponse.json({ empty: true, reason: 'no_positions' }, NO_STORE);

      /* The largest positions carry the risk; the tail beyond the cap is named, not hidden. */
      all.sort((a, b) => b.rough - a.rough);
      const holdings = all.slice(0, MAX_PORTFOLIO_HOLDINGS);
      const beyondCap = all.slice(MAX_PORTFOLIO_HOLDINGS).map((h) => h.ticker);

      const to = new Date().toISOString().slice(0, 10);
      const from = new Date(Date.now() - LOOKBACK_DAYS * 86400000).toISOString().slice(0, 10);
      const load = async (ticker) => {
        try {
          return (await getDailyBars(ticker, from, to)).candles || [];
        } catch {
          return [];
        }
      };
      const [benchmark, ...candles] = await Promise.all([
        load(BENCHMARK),
        ...holdings.map((h) => load(h.ticker)),
      ]);
      const series = {};
      holdings.forEach((h, i) => {
        series[h.ticker] = candles[i];
      });

      const report = portfolioRisk({
        holdings: holdings.map(({ ticker, quantity }) => ({ ticker, quantity })),
        cash,
        series,
        benchmark,
      });
      if (report.empty) {
        return NextResponse.json(
          { empty: true, reason: 'no_history', skipped: report.skipped },
          NO_STORE,
        );
      }
      /* Sector of each holding, from the cached company profile. A lookup
         that fails leaves that holding unclassified; it never blocks the report. */
      const sectorOf = {};
      await Promise.all(
        report.holdings.map(async (h) => {
          try {
            const profile = await FmpAPI.getCompanyProfile(h.ticker.replace(/\./g, '-'));
            const sector = typeof profile?.sector === 'string' ? profile.sector.trim() : '';
            if (sector) sectorOf[h.ticker] = sector;
          } catch {
            /* unclassified */
          }
        }),
      );
      const sectors = Object.keys(sectorOf).length ? sectorExposure(report.holdings, sectorOf) : [];
      return NextResponse.json(
        { ...report, sectors, sectorOf, source, benchmark: BENCHMARK, beyondCap },
        NO_STORE,
      );
    } catch (err) {
      return safeErrorResponse(err, { context: 'quants/portfolio-risk' });
    }
  },
  { requireAuth: true },
);
