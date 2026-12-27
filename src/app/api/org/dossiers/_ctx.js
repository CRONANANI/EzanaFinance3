/**
 * Shared plumbing for the /api/org/dossiers routes (not a route itself).
 * Membership comes from org_members via the session; the org id, role and
 * member id are never read from the request.
 */
import { NextResponse } from 'next/server';
import { getAdminClient, getUserClient } from '@/lib/supabase';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { isDossierSampleViewer } from '@/lib/org-dossiers-sample';

/** `user` is the verified session user from withApiGuard (sample content is decided from it). */
export async function dossierContext(user = null) {
  const supabase = getUserClient();
  const member = await getCurrentOrgMember(supabase);
  if (!member || member.is_active === false) {
    return { response: NextResponse.json({ error: 'Not an org member' }, { status: 403 }) };
  }
  return {
    supabase,
    admin: getAdminClient(),
    member: { ...member, sampleViewer: await isDossierSampleViewer(user) },
  };
}

/** Shape a server-module result. Database messages never reach the client on a 500. */
export function respond(result, okStatus = 200) {
  if (result?.error) {
    const status = result.status || 500;
    const error = status >= 500 ? 'Something went wrong. Try again.' : result.error;
    if (status >= 500) console.error('[org-dossiers]', result.error);
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: okStatus });
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
