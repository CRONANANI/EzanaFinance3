/**
 * GET /api/empire/power-layers
 *
 * The Market Analysis power-map layers that are the same concept as a Global
 * Power Rankings dimension (trade, economic output, military, infrastructure,
 * debt), from the published Empire snapshot, keyed by ISO2. See
 * src/lib/empire/power-layers.js for what is and is not mapped.
 */
import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getEmpireSnapshot } from '@/lib/empire-public-store';
import { powerLayerScores, EMPIRE_POWER_LAYERS } from '@/lib/empire/power-layers';

export const revalidate = 3600;

export const GET = withApiGuard(
  async () => {
    const snap = await getEmpireSnapshot();
    if (!snap) return NextResponse.json({ error: 'Empire snapshot unavailable.' }, { status: 503 });
    const { layers, names } = powerLayerScores(snap);
    return NextResponse.json(
      {
        source: 'Ezana Global Power Rankings',
        snapshot: snap.snapshot,
        year: snap.year,
        methodologyVersion: snap.methodology?.version ?? null,
        mapping: EMPIRE_POWER_LAYERS,
        layers,
        names,
      },
      { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } },
    );
  },
  { requireAuth: false },
);
