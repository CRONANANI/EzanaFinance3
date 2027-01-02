import 'server-only';
import { cookies } from 'next/headers';
import { contextOrgMember } from '@/lib/app-context/server';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { getUserClient } from '@/lib/supabase';
import { WORKSPACE_COOKIE, decodeWorkspace } from './prefs';

/** The reader's workspace preference, for the first paint. Display only. */
export function readWorkspace() {
  try {
    return decodeWorkspace(cookies().get(WORKSPACE_COOKIE)?.value);
  } catch {
    return decodeWorkspace('');
  }
}

/**
 * Whether the reader gets the council sidebar around a page that others can open too. A council
 * page (rankings, competitions, the desk): any active member. A page of the member's own (`own`:
 * professional profile, messages): only while they are using Organization.
 */
export async function hasCouncilSidebar({ own = false } = {}) {
  const client = getUserClient();
  const member = own
    ? await contextOrgMember(client)
    : await getCurrentOrgMember(client).catch(() => null);
  return Boolean(member);
}
