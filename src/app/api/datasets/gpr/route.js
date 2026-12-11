import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { getGprBundle } from '@/lib/lighthouse/gpr';

/* One country's full monthly Geopolitical Risk history (since 1985), for the
   country panel on /datasets/geopolitical-risk. Public data, read from the
   page's cached bundle, so a request never adds a database read. */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req) {
  const rl = await checkRateLimit(`gpr-country:${getClientIp(req)}`, { limit: 90, window: '60 s' });
  if (!rl.success) return rateLimitResponse(rl);
  const iso3 = String(new URL(req.url).searchParams.get('country') || '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(iso3)) {
    return NextResponse.json(
      { error: 'country must be an ISO 3166 alpha-3 code' },
      { status: 400 },
    );
  }
  const bundle = await getGprBundle();
  if (bundle.status === 'error') {
    return NextResponse.json({ error: bundle.error }, { status: 503 });
  }
  if (bundle.status === 'empty') {
    return NextResponse.json({ error: 'No index data is loaded yet.' }, { status: 404 });
  }
  const c = bundle.countries.find((x) => x.iso3 === iso3);
  if (!c) return NextResponse.json({ error: 'No index for this country.' }, { status: 404 });
  return NextResponse.json(
    { iso3: c.iso3, name: c.name, months: bundle.months, values: c.values },
    { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } },
  );
}
