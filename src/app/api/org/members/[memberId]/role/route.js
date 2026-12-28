import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getUserClient, getAdminClient, isServerSupabaseConfigured } from '@/lib/supabase';

import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { logOrgAccess } from '@/lib/security-audit';
import { defaultSubRole, normalizeSubRole } from '@/lib/org-permissions-config';
import {
  tierOf,
  roleForTier,
  isValidTier,
  canEditMember,
  assignableTiers,
} from '@/lib/org-hierarchy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LAST_EXECUTIVE = 'This is the last active executive. Make someone else an executive first.';

async function resolveParams(context) {
  return (await context?.params) || {};
}

/* PATCH /api/org/members/:memberId/role — change a member's council tier.
   Executives only (lib/org-hierarchy.js): the President edits anyone, other
   executives only lower ranks. The write goes through the service-role client
   because the rank rule is not in the row policies, so authorization happens
   here, in code, every time. The database keeps the last executive. */
export const PATCH = withApiGuard(
  async (request, user, context) => {
    const supabase = getUserClient();
    const editor = await getCurrentOrgMember(supabase);
    if (!editor) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });

    const { memberId } = await resolveParams(context);
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    const newTier = body?.tier;
    if (!isValidTier(newTier)) {
      return NextResponse.json({ error: 'Invalid tier' }, { status: 400 });
    }

    // Load the full active roster once — needed for the subtree walk.
    const { data: members, error: memErr } = await supabase
      .from('org_members')
      .select('id, user_id, display_name, role, sub_role, tier, title, team_id, reports_to')
      .eq('org_id', editor.org_id)
      .eq('is_active', true);
    if (memErr) return NextResponse.json({ error: 'Failed to load members' }, { status: 500 });

    const membersById = new Map((members || []).map((m) => [m.id, m]));
    const editorRow = membersById.get(editor.id);
    const target = membersById.get(memberId);
    if (!target) {
      return NextResponse.json({ error: 'Member not found in your organization' }, { status: 404 });
    }

    if (!canEditMember(editorRow, target, membersById)) {
      return NextResponse.json(
        {
          error: 'Only an executive can change ranks, and only for members below their own rank',
        },
        { status: 403 },
      );
    }
    if (!assignableTiers(editorRow).includes(newTier)) {
      return NextResponse.json(
        { error: 'You can only assign roles below your own rank' },
        { status: 403 },
      );
    }

    const oldTier = tierOf(target).id;
    const oldRole = target.role;
    const newRole = roleForTier(newTier);
    if (oldTier === newTier) {
      return NextResponse.json({ ok: true, member: target, unchanged: true });
    }

    if (!isServerSupabaseConfigured()) {
      return NextResponse.json(
        { error: 'Server is not configured for role management' },
        { status: 503 },
      );
    }
    const service = getAdminClient();
    const executives = (members || []).filter((m) => m.role === 'executive').length;
    if (target.role === 'executive' && roleForTier(newTier) !== 'executive' && executives <= 1)
      return NextResponse.json({ error: LAST_EXECUTIVE }, { status: 409 });

    // Keep custom titles ("Head of Research"); refresh default ones.
    const update = { tier: newTier, role: newRole };
    // Keep the permission sub-role in step with the new tier when it was unset,
    // invalid for the new role, or still the old tier's default.
    const oldDefault = defaultSubRole(target.role, target.tier);
    const validForNewRole = normalizeSubRole(newRole, target.sub_role, newTier);
    if (
      !target.sub_role ||
      target.sub_role === oldDefault ||
      !validForNewRole.ok ||
      target.role !== newRole
    ) {
      update.sub_role = defaultSubRole(newRole, newTier);
    }
    if (!target.title || target.title === tierOf(target).label) {
      update.title = tierOf({ tier: newTier }).label;
    }

    const { data: updated, error: updErr } = await service
      .from('org_members')
      .update(update)
      .eq('id', target.id)
      .eq('org_id', editor.org_id)
      .select('id, display_name, role, sub_role, tier, title, team_id, reports_to')
      .single();
    if (updErr)
      return updErr.code === 'P0001'
        ? NextResponse.json({ error: LAST_EXECUTIVE }, { status: 409 })
        : NextResponse.json({ error: 'Failed to update role' }, { status: 500 });
    await logOrgAccess(request, {
      action: 'rank_changed',
      actorId: editor.user_id,
      targetId: target.user_id,
      orgId: editor.org_id,
      details: { from: oldRole, to: newRole },
    });

    await service.from('org_role_changes').insert({
      org_id: editor.org_id,
      target_member_id: target.id,
      changed_by_member_id: editor.id,
      old_tier: oldTier,
      new_tier: newTier,
      old_role: oldRole,
      new_role: newRole,
    });

    return NextResponse.json({ ok: true, member: updated });
  },
  { requireAuth: true },
);
