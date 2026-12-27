/**
 * GET /api/auth/is-admin -> { isAdmin: boolean, capabilities: string[] }
 *
 * Lets the browser decide which admin tools to show. Display only: every admin API checks the
 * capability again on the server (src/lib/admin/guard.js). Signed-out callers get none.
 */
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/supabase';
import { adminIdentity, can } from '@/lib/admin/identity';
import { CAPABILITIES } from '@/lib/admin/capabilities';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const identity = await adminIdentity(await getCurrentUser(request));
  return NextResponse.json(
    {
      isAdmin: can(identity, 'console.access'),
      capabilities: Object.keys(CAPABILITIES).filter((c) => can(identity, c)),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
