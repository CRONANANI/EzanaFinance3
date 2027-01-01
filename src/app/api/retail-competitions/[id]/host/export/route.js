/** GET /api/retail-competitions/:id/host/export?kind=registrations|participants|standings|trades|performance|results|invitations  CSV for the host. */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { send } from '@/lib/competitions/retail/http';
import { exportGameCsv } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, user, { params }) => {
    const kind = new URL(request.url).searchParams.get('kind') || 'standings';
    const out = await exportGameCsv(getAdminClient(), user, params?.id, kind);
    if (!out.csv) return send(out);
    return new NextResponse(out.csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${out.filename.replace(/[^\w.-]/g, '')}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  },
  { requireAuth: true },
);
