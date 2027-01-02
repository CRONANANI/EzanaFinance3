import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/admin/guard';
import { Refused } from '@/lib/professional/server';
import { adminCouncils, changeCouncils } from '@/lib/councils/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const send = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
async function answer(fn) {
  try {
    return send({ ok: true, ...(await fn()) });
  } catch (e) {
    if (e instanceof Refused) return send({ ok: false, error: e.message }, e.status);
    console.error('admin councils', e?.message);
    return send({ ok: false, error: 'That did not work. Try again.' }, 500);
  }
}

/** Listings, claims, pilots and demonstration passes. Nothing that is inside a council. */
export const GET = withAdmin('councils.list', () => answer(adminCouncils));
export const POST = withAdmin('councils.change', async (request, { user, audit }) => {
  const body = await request.json().catch(() => ({}));
  audit.target(body.id || null);
  return answer(() => changeCouncils(user.id, body));
});
