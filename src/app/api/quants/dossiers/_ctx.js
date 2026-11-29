/**
 * Shared plumbing for /api/quants/dossiers (not a route). Quant Lab
 * entitlement first (requireFeature 'quant-lab', the existing plan check;
 * nothing new is gated or unlocked), then the principal:
 *   - list and create: the caller personally, plus their active org membership;
 *   - one dossier: the owner if personal, or the caller's membership in THAT
 *     dossier's org (principalForDossier), never the client's claim.
 */
import { NextResponse } from 'next/server';
import { requireFeature } from '@/lib/billing/feature-access';
import { getAdminClient, getUserClient } from '@/lib/supabase';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { principalForDossier } from '@/lib/org-dossiers-server';

export async function quantContext(user) {
  const denied = await requireFeature(user, 'quant-lab');
  if (denied) return { response: denied };
  const supabase = getUserClient();
  const member = await getCurrentOrgMember(supabase).catch(() => null);
  return {
    supabase,
    admin: getAdminClient(),
    user,
    member: member && member.is_active !== false ? member : null,
  };
}

export async function quantDossierContext(user, id) {
  const c = await quantContext(user);
  if (c.response) return c;
  const principal = await principalForDossier(c.supabase, user, id, (sb, orgId) =>
    getCurrentOrgMember(sb, orgId),
  );
  if (!principal) return { response: NextResponse.json({ error: 'Not found' }, { status: 404 }) };
  return { ...c, principal };
}

export { respond, readJson } from '../../org/dossiers/_ctx';
