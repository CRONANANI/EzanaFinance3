import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/admin/guard';
import { Refused } from '@/lib/professional/server';
import { adminNetwork, decideEmployer, grantNetwork } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const send = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
async function answer(fn) {
  try {
    return send({ ok: true, ...(await fn()) });
  } catch (e) {
    if (e instanceof Refused) return send({ ok: false, error: e.message }, e.status);
    console.error('admin network', e?.message);
    return send({ ok: false, error: 'That did not work. Try again.' }, 500);
  }
}

/** Employers, the events they are let into, and the rights given to partners. Nobody's profile. */
export const GET = withAdmin('network.list', () => answer(adminNetwork));

/** { id, step, reason }: approve, reject, suspend, restore or revoke one employer. */
export const POST = withAdmin('network.decide', async (request, { user, audit }) => {
  const body = await request.json().catch(() => ({}));
  audit.target(body.id);
  return answer(() => decideEmployer(user.id, body));
});

/** One right of a partner, or one employer at one event. */
export const PUT = withAdmin('network.grant', async (request, { user, audit }) => {
  const body = await request.json().catch(() => ({}));
  audit.target(body.employer || null);
  return answer(() => grantNetwork(user.id, body));
});
