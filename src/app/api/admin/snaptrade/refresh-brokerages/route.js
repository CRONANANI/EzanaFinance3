import { NextResponse } from 'next/server';
import { refreshBrokerageCache, readSnapTradeError } from '@/lib/snaptrade';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = withAdmin('snaptrade.refresh', async () => {
  try {
    const result = await refreshBrokerageCache();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const info = readSnapTradeError(err);
    console.error('[admin/snaptrade/refresh-brokerages]', info);
    return NextResponse.json(
      { error: 'Refresh failed', detail: info.detail || err?.message },
      { status: 502 },
    );
  }
});

export const OPTIONS = withAdmin('snaptrade.refresh.probe', async () => {
  return new NextResponse(null, { status: 200 });
});
