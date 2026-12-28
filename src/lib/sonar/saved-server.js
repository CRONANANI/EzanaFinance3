// src/lib/sonar/saved-server.js
// Server-only helpers for saved research and share links (Sonar research workspace,
// Nov 13 2026): the caller's seat, the share token and the shared JSON response headers.

import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { isActivePartner } from '@/lib/partner-access';
import { contextOrgMember, runInScope } from '@/lib/app-context/server';
import { currentPlanFor } from './engine/access';
import { SOURCE_DATASET } from './engine/planner';
import { SONAR_DATASETS } from './entitlements';
import { scopeOfStoredRun } from './data-scope';
import { datasetsFor, limitSnapshot, limitSummary } from './presentation/stored-access';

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
  const member = await getCurrentOrgMember(userClient).catch(
    () => true,
  ); /* unreadable: may not share */
  if (member) return 'org';
  return (await isActivePartner(userClient, user).catch(() => true)) ? 'partner' : 'regular';
}

/**
 * The saved items the reader may see in the version they are using. One saved from a council's
 * run is shown only while they are using that council.
 */
export async function savedInScope(supabase, userId, items) {
  const ids = [...new Set(items.map((i) => i.run_id).filter(Boolean))];
  /* Research whose run cannot be found is shown only when the saved copy itself says whose it is. */
  const lost = (i) => !i.run_id && i.kind !== 'ping';
  if (!ids.length && !items.some(lost)) return items;
  const [{ data: runs, error }, member] = await Promise.all([
    ids.length
      ? supabase
          .from('sonar_research_runs')
          .select('id, org_id')
          .eq('user_id', userId)
          .in('id', ids)
      : { data: [] },
    contextOrgMember(supabase),
  ]);
  if (error) throw error;
  const orgOf = new Map((runs || []).map((r) => [r.id, r.org_id || null]));
  const unplaced = items.filter((i) => lost(i) || (i.run_id && !orgOf.has(i.run_id)));
  const own = new Map();
  if (unplaced.length) {
    const { data } = await supabase
      .from('sonar_saved_research')
      .select('id, org_id, data_scope')
      .eq('user_id', userId)
      .in(
        'id',
        unplaced.map((i) => i.id),
      );
    for (const r of data || [])
      if (r.data_scope && r.data_scope !== 'unknown') own.set(r.id, r.org_id || null);
  }
  const here = member?.org_id || null;
  return items.filter((i) => {
    if (unplaced.includes(i)) return own.has(i.id) && runInScope(own.get(i.id), here);
    return runInScope(i.run_id ? orgOf.get(i.run_id) : null, here);
  });
}

/**
 * Whether a saved answer may be published by link: its run exists, is the reader's own and was
 * made from public data only (data-scope.js). A council's work, an attached file, the reader's own
 * portfolio, a quick answer with no run, and a run that does not say are not. Unreadable is no.
 */
export async function mayPublishRun(supabase, userId, runId) {
  if (!runId) return false;
  const { data, error } = await supabase
    .from('sonar_research_runs')
    .select('user_id, org_id, attachment_name, report')
    .eq('id', runId)
    .maybeSingle();
  if (error || !data || data.user_id !== userId) return false;
  return scopeOfStoredRun(data) === 'public';
}

/**
 * A stored copy ({ depth, snapshot }) as this reader's plan shows it, with the names of what was
 * withheld. A plan that cannot be read counts as the free one (engine/access.js).
 */
export async function limitForReader(request, userId, row, { planOf = currentPlanFor } = {}) {
  const plan = await planOf(request, userId);
  const depth = row?.depth || row?.snapshot?.plan?.spec?.depth || row?.snapshot?.depth || null;
  const gates = { sourceDataset: SOURCE_DATASET };
  const { snapshot, withheld } = limitSnapshot(row?.snapshot, datasetsFor(plan, depth), gates);
  return {
    snapshot: snapshot || null,
    withheld: withheld.map((d) => SONAR_DATASETS[d]?.label).filter(Boolean),
    summaryOf: (s) => limitSummary(s, plan.datasets, gates),
  };
}

/** 32 random bytes as hex, made on the server only. Never logged. */
export const newShareToken = () => crypto.randomBytes(32).toString('hex');

/** The answer when the workspace tables are not migrated yet. */
export const NOT_READY = { error: 'Saved research is not available yet.' };
