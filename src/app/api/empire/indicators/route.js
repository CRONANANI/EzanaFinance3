/**
 * GET /api/empire/indicators?ids=wgi_rl_est,wgi_ge_est&countries=USA,CHN&from=2010
 *
 * Country indicators from the shared indicator store (Worldwide Governance
 * Indicators today), with source, licence and release metadata. These are
 * shadow indicators: they are not Empire scores and are not in the composite.
 * Missing observations are absent, never zero.
 */
import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getCountryIndicators } from '@/lib/empire-public-store';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request) => {
    const sp = new URL(request.url).searchParams;
    const ids = String(sp.get('ids') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const countries = String(sp.get('countries') || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const from = Number.parseInt(sp.get('from') || '', 10);
    const to = Number.parseInt(sp.get('to') || '', 10);
    if (!ids.length) {
      return NextResponse.json({ error: 'ids is required.' }, { status: 400 });
    }
    const out = await getCountryIndicators({
      indicatorIds: ids,
      countries,
      yearFrom: Number.isInteger(from) ? from : undefined,
      yearTo: Number.isInteger(to) ? to : undefined,
    });
    if (!out) {
      return NextResponse.json({ error: 'Indicators are unavailable.' }, { status: 503 });
    }
    return NextResponse.json(
      { shadow: true, ...out },
      { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } },
    );
  },
  { requireAuth: false },
);
