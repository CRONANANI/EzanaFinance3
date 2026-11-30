import { NextResponse } from 'next/server';
import { getLazyAdminClient } from '@/lib/supabase';
import { sessionFromRequest } from '../_session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const admin = getLazyAdminClient();

/** GET -> { enabled, available } : the "code every time I log in" setting. */
export async function GET(request) {
  const { user } = await sessionFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  const { data, error } = await admin
    .from('profiles')
    .select('login_otp_enabled')
    .eq('id', user.id)
    .maybeSingle();
  if (error) return NextResponse.json({ enabled: false, available: false });
  return NextResponse.json({ enabled: data?.login_otp_enabled === true, available: true });
}

/** PATCH { enabled:boolean } -> { enabled } ; takes effect at the next sign-in. */
export async function PATCH(request) {
  const { user } = await sessionFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.enabled !== 'boolean')
    return NextResponse.json({ error: 'enabled must be true or false.' }, { status: 400 });
  const { error } = await admin
    .from('profiles')
    .update({ login_otp_enabled: body.enabled })
    .eq('id', user.id);
  if (error)
    return NextResponse.json({ error: 'This setting is not available yet.' }, { status: 503 });
  return NextResponse.json({ enabled: body.enabled });
}
