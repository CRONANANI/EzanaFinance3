import { NextResponse } from 'next/server';
import { withApiGuard, safeErrorResponse } from '@/lib/api-guard';
import { getAdminClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const TICKER = /^[A-Z][A-Z0-9.\-]{0,9}$/;

/**
 * GET /api/portfolio/sectors?tickers=AAPL,MSFT (Dec 6 2026)
 * GICS sector per ticker from the ticker_sectors reference table, for the US Equities
 * Portfolio workspace. Reference data only (no user data). A ticker with no row is left
 * out, so the page shows it as Unclassified rather than guessing. At most 100 tickers.
 */
export const GET = withApiGuard(
  async (request) => {
    try {
      const tickers = [
        ...new Set(
          String(request.nextUrl.searchParams.get('tickers') || '')
            .split(',')
            .map((t) => t.trim().toUpperCase())
            .filter((t) => TICKER.test(t)),
        ),
      ].slice(0, 100);
      if (!tickers.length) return NextResponse.json({ sectors: {} });
      const { data, error } = await getAdminClient()
        .from('ticker_sectors')
        .select('ticker, sector, is_current, updated_at')
        .in('ticker', tickers);
      if (error) return safeErrorResponse(error, { context: 'portfolio/sectors' });
      const sectors = {};
      for (const r of data || []) {
        if (!r.sector || r.is_current === false) continue;
        sectors[r.ticker] = r.sector;
      }
      return NextResponse.json(
        { sectors },
        { headers: { 'Cache-Control': 'private, max-age=3600' } },
      );
    } catch (err) {
      return safeErrorResponse(err, { context: 'portfolio/sectors' });
    }
  },
  { requireAuth: true },
);
