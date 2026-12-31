import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { safeErrorResponse, withApiGuard } from '@/lib/api-guard';
import { getAdminClient } from '@/lib/supabase';
import { rankCompanies, searchWords } from '@/lib/watchlist/industry-search';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const rowsOf = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data || [];
};

/* Public company records only, the same for every member, so one answer serves all for a day. */
const search = unstable_cache(
  async (words) => {
    const db = getAdminClient();
    const found = rowsOf(
      await db
        .from('company_industry')
        .select('ticker, cik, entity_name, sic_description')
        /* searchWords() leaves letters and digits only, so nothing in a word can end the filter. */
        .or(
          words
            .flatMap((w) => [`sic_description.ilike.%${w}%`, `entity_name.ilike.%${w}%`])
            .join(','),
        )
        .limit(1000),
    );
    const tickers = found.map((r) => r.ticker);
    const since = new Date(Date.now() - 500 * 864e5).toISOString().slice(0, 10);
    const batches = [];
    for (let i = 0; i < Math.min(tickers.length, 800); i += 100)
      batches.push(tickers.slice(i, i + 100));
    const assets = await Promise.all(
      batches.map((some) =>
        db
          .from('sec_fundamentals')
          .select('ticker, value')
          .in('ticker', some)
          .eq('concept', 'assets')
          .eq('unit', 'USD')
          .gte('period_end', since)
          .limit(1000)
          .then(rowsOf),
      ),
    );
    const size = new Map();
    for (const r of assets.flat())
      size.set(r.ticker, Math.max(size.get(r.ticker) || 0, Number(r.value) || 0));
    return rankCompanies(found, words, size);
  },
  ['watchlist-suggest-v1'],
  { revalidate: 86400 },
);

/** GET /api/watchlists/suggest?q=steel  companies by industry or name, largest first */
export const GET = withApiGuard(async (request) => {
  try {
    const q = (new URL(request.url).searchParams.get('q') || '').slice(0, 60);
    const words = searchWords(q);
    return NextResponse.json({ companies: words.length ? await search(words) : [] });
  } catch (error) {
    return safeErrorResponse(error, { context: 'watchlist-suggest' });
  }
});
