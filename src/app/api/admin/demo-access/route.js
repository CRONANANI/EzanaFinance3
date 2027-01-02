/**
 * Demo accounts for prospects (src/lib/demo/access.js). Capability users.manage.
 * GET                                        every link, with how often it was opened
 * POST  { name, company?, note?, days? }     a new link; its address is in this answer only
 * PATCH { id, action: 'off' | 'reset' }      switch it off, or delete what the account did
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { sanitizeUUID } from '@/lib/sanitize';
import { withAdmin } from '@/lib/admin/guard';
import { createDemo, listDemos, resetDemo, switchOffDemo } from '@/lib/demo/access';

export const dynamic = 'force-dynamic';

const send = ({ status, body }) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export const GET = withAdmin('demo.list', async () => send(await listDemos(getAdminClient())));

export const POST = withAdmin('demo.create', async (request, { user, audit }) => {
  const body = await request.json().catch(() => ({}));
  const out = await createDemo(getAdminClient(), user, body || {});
  audit.target(out.body.demo?.id);
  return send(out);
});

export const PATCH = withAdmin('demo.change', async (request, { user, audit }) => {
  const body = await request.json().catch(() => ({}));
  const id = sanitizeUUID(body?.id);
  const action = body?.action;
  if (!id || !['off', 'reset'].includes(action))
    return send({ status: 400, body: { ok: false, error: 'Choose a demo and what to do.' } });
  audit.target(id, { change: action });
  const db = getAdminClient();
  return send(action === 'off' ? await switchOffDemo(db, user, id) : await resetDemo(db, id));
});
