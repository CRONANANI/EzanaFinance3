/**
 * GET /api/readyz: readiness, for the uptime monitor (docs/ops/UPTIME.md).
 * 200 when the database answers within 3 s, else 503. Providers are
 * informational. Anonymous callers see the status only; admins (session or
 * admin token, the existing admin check) see the breakdown. Not rate
 * limited, never cached.
 */
import { NextResponse } from 'next/server';
import { isOperator } from '@/lib/admin/guard';
import { readiness, NO_STORE } from '@/lib/health/readiness';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { ready, body } = await readiness();
  const operator = await isOperator(request);
  return NextResponse.json(operator ? body : { status: body.status, timestamp: body.timestamp }, {
    status: ready ? 200 : 503,
    headers: NO_STORE,
  });
}
