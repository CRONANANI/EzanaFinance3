// src/lib/sonar/saved-server.js
// Server-only helpers for saved research and share links (Sonar research workspace,
// Nov 13 2026): the caller's seat, the share token and the shared JSON response headers.

import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { isActivePartner } from '@/lib/partner-access';
import { contextOrgMember, runInScope } from '@/lib/app-context/server';

export const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };

/** JSON with Cache-Control: private, no-store. */
export const json = (body, status = 200) =>
  NextResponse.json(body, { status, headers: PRIVATE_HEADERS });

/**
 * 'org' | 'partner' | 'regular' for the sharing rule, from what the account IS and not what it
 * is using: a council member may not publish research by link, and switching to Personal must
 * not get around that.
 */
export async function sonarSeat(userClient, user) {
  const member = await getCurrentOrgMember(userClient).catch(() => null);
  if (member) return 'org';
  return (await isActivePartner(userClient, user).catch(() => false)) ? 'partner' : 'regular';
}

/**
 * The saved items the reader may see in the version they are using. One saved from a council's
 * run is shown only while they are using that council.
 */
export async function savedInScope(supabase, userId, items) {
  const ids = [...new Set(items.map((i) => i.run_id).filter(Boolean))];
  if (!ids.length) return items;
  const [{ data: runs, error }, member] = await Promise.all([
    supabase.from('sonar_research_runs').select('id, org_id').eq('user_id', userId).in('id', ids),
    contextOrgMember(supabase),
  ]);
  if (error) throw error;
  const orgOf = new Map((runs || []).map((r) => [r.id, r.org_id]));
  return items.filter((i) => runInScope(orgOf.get(i.run_id) || null, member?.org_id || null));
}

/** Whether a run was made inside a council. Unreadable counts as yes: it is not published. */
export async function isCouncilRun(supabase, runId) {
  const { data, error } = await supabase
    .from('sonar_research_runs')
    .select('id, org_id')
    .eq('id', runId)
    .maybeSingle();
  return Boolean(error) || !data || Boolean(data.org_id);
}

/** 32 random bytes as hex, made on the server only. Never logged. */
export const newShareToken = () => crypto.randomBytes(32).toString('hex');

/** The answer when the workspace tables are not migrated yet. */
export const NOT_READY = { error: 'Saved research is not available yet.' };
