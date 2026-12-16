/**
 * GET /api/politicians/sentiment?year=YYYY[&party=D|R] : congressional market sentiment.
 *
 *   party    optional (Dec 16 2026): D or R scopes every measure to that party's
 *            members (by congress_members.party), through the *_party SQL
 *            functions. Without it, all of Congress. If those functions are not
 *            installed yet the response is { ok: false, partyUnavailable: true }
 *            with 503, so the page can say the party view is not ready rather
 *            than show all of Congress under a party label.
 *
 *   years    every transaction year on file, oldest first, each with its
 *            breadth (share of leaning members who were net buyers), buy
 *            share of trades, dollar net flow and Bullish / Neutral / Bearish
 *   year     the year the sector rows are for (the asked year when on file,
 *            else the latest)
 *   sectors  that year by GICS sector, most traded first
 *   prevSectors  the year before, same shape (null when not on file), for
 *            the change in each sector's net buying
 *   latestTrade  the newest trade date on file (how far the year reaches)
 *   rotation and outlook (per year): money into bonds and defensive sectors
 *            against cyclicals, and the economic outlook that combines it
 *            with breadth (Expansion / Mixed / Slowdown risk)
 *
 * Computed in SQL over every stored disclosure (see
 * lib/politicians/sentiment.js for the rules). 503 when the functions or the
 * service key are unavailable.
 */
import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { getAdminClient, isServerSupabaseConfigured } from '@/lib/supabase';
import { outlookFor, rotationFor, shapeRow } from '@/lib/politicians/sentiment';

export const revalidate = 900;

export async function GET(request) {
  const rl = await checkRateLimit(`pol:sentiment:${getClientIp(request)}`, {
    interval: 60000,
    limit: 60,
  });
  if (!rl.success) return rateLimitResponse(rl);
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Sentiment unavailable.' }, { status: 503 });
  }

  let client;
  try {
    client = getAdminClient();
  } catch {
    return NextResponse.json({ ok: false, error: 'Sentiment unavailable.' }, { status: 503 });
  }

  const sp = new URL(request.url).searchParams;
  const partyRaw = String(sp.get('party') || '').toUpperCase();
  const party = partyRaw === 'D' || partyRaw === 'R' ? partyRaw : null;
  const rpc = (name, args = {}) =>
    party ? client.rpc(`${name}_party`, { ...args, p_party: party }) : client.rpc(name, args);

  const [byYear, rot] = await Promise.all([
    rpc('congress_sentiment_by_year'),
    rpc('congress_rotation_by_year'),
  ]);
  if (party && byYear.error) {
    console.warn(`[politicians/sentiment] party ${party}: ${byYear.error.message}`);
    return NextResponse.json(
      { ok: false, party, partyUnavailable: true, error: 'Party view unavailable.' },
      { status: 503 },
    );
  }
  if (rot.error) console.warn(`[politicians/sentiment] rotation: ${rot.error.message}`);
  const rotByYear = new Map((rot.data || []).map((r) => [Number(r.yr), rotationFor(r)]));
  if (byYear.error) {
    console.warn(`[politicians/sentiment] ${byYear.error.message}`);
    return NextResponse.json({ ok: false, error: 'Sentiment unavailable.' }, { status: 503 });
  }
  const years = (byYear.data || [])
    .map((r) => {
      const base = shapeRow(r);
      const rotation = rotByYear.get(Number(r.yr)) || null;
      return {
        year: Number(r.yr),
        ...base,
        rotation,
        outlook: outlookFor(base.breadth ?? NaN, rotation?.tilt ?? NaN),
      };
    })
    .filter((r) => Number.isInteger(r.year));
  if (!years.length) {
    return NextResponse.json({ ok: true, party, years: [], year: null, sectors: [] });
  }

  const asked = Number.parseInt(sp.get('year') || '', 10);
  const year = years.some((y) => y.year === asked) ? asked : years[years.length - 1].year;

  /* The prior year's sectors too, by the same function and rules, so the
     page can show what changed; null when that year is not on file. The
     newest trade date on file says how far the current year reaches. */
  const hasPrev = years.some((y) => y.year === year - 1);
  const [bySector, byPrev, latest] = await Promise.all([
    rpc('congress_sector_sentiment', { p_year: year }),
    hasPrev ? rpc('congress_sector_sentiment', { p_year: year - 1 }) : null,
    client
      .from('congress_trades')
      .select('transaction_date')
      .order('transaction_date', { ascending: false })
      .limit(1),
  ]);
  if (bySector.error) {
    console.warn(`[politicians/sentiment] sectors: ${bySector.error.message}`);
  }
  if (byPrev?.error) {
    console.warn(`[politicians/sentiment] prior sectors: ${byPrev.error.message}`);
  }
  const sectors = (bySector.data || []).map((r) => ({ sector: r.sector, ...shapeRow(r) }));
  const prevSectors =
    byPrev && !byPrev.error
      ? (byPrev.data || []).map((r) => ({ sector: r.sector, ...shapeRow(r) }))
      : null;
  const latestTrade = latest?.error ? null : latest?.data?.[0]?.transaction_date || null;

  return NextResponse.json(
    { ok: true, party, years, year, sectors, prevSectors, latestTrade },
    { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600' } },
  );
}
