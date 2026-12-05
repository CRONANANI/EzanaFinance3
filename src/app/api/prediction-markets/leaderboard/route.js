/**
 * GET /api/prediction-markets/leaderboard
 *   ?venue=polymarket&window=day|week|month|all&by=pnl|vol&category=<page slug>
 *   ?venue=kalshi&by=pnl|vol
 *
 * Top 10 traders as each venue publishes them. Polymarket (Data API v2 since
 * Dec 2026; v1 was retired) maps the page category onto its leaderboard
 * categories and falls back to the overall board when none maps or
 * Polymarket rejects it; `category` in the answer is the board returned.
 * Polymarket volume is in shares (`volumeUnit`), not dollars. Kalshi publishes a 30-day board of opted-in traders;
 * its values are returned raw because their unit is not documented.
 * Public, CDN-cached for ten minutes.
 */
import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { LEADERBOARD_CATEGORY } from '@/lib/prediction-markets/page-model';
import {
  PM_WINDOWS,
  kalshiLeaderboard,
  polymarketLeaderboard,
} from '@/lib/prediction-markets/providers';

export const dynamic = 'force-dynamic';

const CACHE = 'public, max-age=120, s-maxage=600, stale-while-revalidate=1200';

export const GET = withApiGuard(
  async (request) => {
    const sp = new URL(request.url).searchParams;
    const venue = sp.get('venue') === 'kalshi' ? 'kalshi' : 'polymarket';
    const by = sp.get('by') === 'vol' ? 'vol' : 'pnl';

    if (venue === 'kalshi') {
      const rows = await kalshiLeaderboard({ by });
      if (rows == null) {
        return NextResponse.json(
          { error: 'Leaderboard unavailable' },
          { status: 502, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      return NextResponse.json(
        { venue, by, window: '30d', category: null, rows },
        { headers: { 'Cache-Control': CACHE } },
      );
    }

    const window = PM_WINDOWS[sp.get('window')] ? sp.get('window') : 'week';
    const requested = LEADERBOARD_CATEGORY[sp.get('category')] || null;
    const board = await polymarketLeaderboard({ window, by, category: requested });
    if (board == null) {
      return NextResponse.json(
        { error: 'Leaderboard unavailable' },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    /* category: the board actually returned (null when Polymarket has no
       board for the requested one and the overall board stands in). */
    return NextResponse.json(
      {
        venue,
        by,
        window,
        category: board.category ? board.category.toUpperCase() : null,
        volumeUnit: 'shares',
        rows: board.rows,
      },
      { headers: { 'Cache-Control': CACHE } },
    );
  },
  { requireAuth: false },
);
