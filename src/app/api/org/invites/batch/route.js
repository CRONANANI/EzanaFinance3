import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getUserClient, getAdminClient, isServerSupabaseConfigured } from '@/lib/supabase';
import { getCurrentOrgMember, assertOrgRole } from '@/lib/org-trading-server';
import { normalizeSubRole } from '@/lib/org-permissions-config';
import { resend } from '@/lib/services/resend';
import { inviterScope, validateInviteScope } from '@/lib/org-invites';
import { INVITE_BATCH_MAX, runInviteBatch } from '@/lib/org-invite-batch';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ROLES = ['executive', 'portfolio_manager', 'analyst'];

/**
 * POST /api/org/invites/batch (Dec 6 2026) { emails[], role, sub_role?, team_id?, cohort_id?,
 * can_invite? }: up to 25 invites with one role and one set of options, from the Invite &
 * Onboarding settings. The same authorization as POST /api/org/invites, checked once on the
 * server for the active organization: executives, or members granted can_invite
 * (non-executive roles only, and they cannot pass the right on). Every address is checked
 * against the organization's email domain, pending invites and active members, created one at
 * a time with its own audit entry and email, and reported individually
 * (lib/org-invite-batch). The response never claims a send that failed. Strict rate limit.
 */
export const POST = withApiGuard(
  async (request) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    const scope = inviterScope(member, assertOrgRole);
    if (!scope) {
      return NextResponse.json({ error: 'You do not have permission to invite' }, { status: 403 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    const emails = Array.isArray(body?.emails) ? body.emails.map((e) => String(e ?? '')) : [];
    if (!emails.some((e) => e.trim())) {
      return NextResponse.json({ error: 'Add at least one email' }, { status: 400 });
    }
    if (emails.length > INVITE_BATCH_MAX) {
      return NextResponse.json(
        { error: `Up to ${INVITE_BATCH_MAX} invites at a time` },
        { status: 400 },
      );
    }
    const role = ROLES.includes(body?.role) ? body.role : 'analyst';
    if (scope === 'own' && role === 'executive') {
      return NextResponse.json({ error: 'Only executives can invite executives' }, { status: 403 });
    }
    const canInvite = scope === 'all' && body?.can_invite === true;
    const sub = normalizeSubRole(role, body?.sub_role);
    if (!sub.ok) return NextResponse.json({ error: sub.error }, { status: 400 });

    if (!isServerSupabaseConfigured()) {
      return NextResponse.json({ error: 'Server not configured for invites' }, { status: 503 });
    }
    const service = getAdminClient();
    const { data: org } = await service
      .from('organizations')
      .select('name, email_domain')
      .eq('id', member.org_id)
      .maybeSingle();
    const scopeErr = await validateInviteScope(service, member.org_id, {
      team_id: body?.team_id || null,
      cohort_id: body?.cohort_id || null,
    });
    if (scopeErr) return NextResponse.json({ error: scopeErr }, { status: 400 });

    const { results, summary } = await runInviteBatch(
      {
        service,
        resendClient: resend,
        member,
        org,
        role,
        subRole: sub.value,
        teamId: body?.team_id || null,
        cohortId: body?.cohort_id || null,
        canInvite,
      },
      emails,
    );
    return NextResponse.json({ ok: true, results, summary });
  },
  { requireAuth: true, strict: true },
);
