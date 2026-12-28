import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getUserClient, getAdminClient, isServerSupabaseConfigured } from '@/lib/supabase';

import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { logOrgAction } from '@/lib/org-audit';
import { isRecruiter } from '@/lib/org-interviewers';
import { resend } from '@/lib/services/resend';
import { resolveProvisionRoleTier } from '@/lib/org-provision';
import { defaultSubRole } from '@/lib/org-permissions-config';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://ezana.world';

const escapeHtml = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/* Welcome email with a set-password link. Provisioned accounts are created
   without a password, so without this the member's only way in was "Forgot
   password?". Best effort: a failure is reported, never fatal. The link
   uses Supabase's recovery token, so it expires on the project's email OTP
   expiry (Auth settings); after that, "Forgot password?" on the org login
   sends a fresh one. */
async function sendWelcomeEmail(service, { email, fullName, orgName }) {
  try {
    const { data, error } = await service.auth.admin.generateLink({ type: 'recovery', email });
    const hashed = data?.properties?.hashed_token;
    if (error || !hashed) return { sent: false, reason: 'link' };
    const link = `${SITE_URL}/auth/reset-password?token_hash=${encodeURIComponent(
      hashed,
    )}&type=recovery`;
    const from = process.env.RESEND_FROM_EMAIL || 'Ezana Finance <noreply@ezana.world>';
    const first = escapeHtml(String(fullName || '').split(' ')[0] || 'there');
    const org = escapeHtml(orgName || 'your investment council');
    // email-category: transactional (always sent: account provisioning invite; see src/lib/email/preferences.js)
    const { error: sendErr } = await resend.emails.send({
      from,
      to: email,
      subject: `Welcome to ${orgName || 'your council'} on Ezana: set your password`,
      html: `<div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; color: #0f172a;">
  <p>Hi ${first},</p>
  <p>You've been accepted to ${org} on Ezana Finance. Set a password to activate your account.</p>
  <p style="margin: 28px 0;"><a href="${link}" style="background: #10b981; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">Set your password</a></p>
  <p>Then sign in at <a href="${SITE_URL}/auth/org-login">${SITE_URL.replace(/^https?:\/\//, '')}/auth/org-login</a>.</p>
  <p style="color: #64748b; font-size: 13px;">If the button has expired, use "Forgot password?" on that page to get a new link.</p>
</div>`,
    });
    return sendErr ? { sent: false, reason: 'send' } : { sent: true };
  } catch {
    return { sent: false, reason: 'error' };
  }
}

async function resolveParams(context) {
  return (await context?.params) || {};
}

const MEMBER_SELECT =
  'id, user_id, display_name, role, title, tier, team_id, reports_to, cohort_id, lifecycle_status, joined_at, mentor_member_id';

/* POST /api/org/applicants/:id/provision — accept → provision, in ONE call.
   Idempotent. Creates the account, then the org_members row, slots it into the
   org chart (reports_to / team_id / title / tier), stamps cohort_id +
   lifecycle_status='onboarding', pairs a mentor, and links the applicant back
   via provisioned_member_id. The onboarding track is the cohort's onboarding
   tasks — the new member appears in that matrix automatically by being an
   onboarding member of the cohort (see the onboarding route). */
export const POST = withApiGuard(
  async (request, user, context) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    if (!(await isRecruiter(supabase, member))) {
      return NextResponse.json(
        { error: 'You need the Manage recruiting right for this' },
        { status: 403 },
      );
    }
    const { id } = await resolveParams(context);

    const { data: applicant } = await getAdminClient()
      .from('org_applicants')
      .select('*')
      .eq('id', id)
      .eq('org_id', member.org_id)
      .maybeSingle();
    if (!applicant) return NextResponse.json({ error: 'Applicant not found' }, { status: 404 });

    // ── Idempotency: if already provisioned, return the existing member. ──────
    if (applicant.provisioned_member_id) {
      const { data: existing } = await supabase
        .from('org_members')
        .select(MEMBER_SELECT)
        .eq('id', applicant.provisioned_member_id)
        .eq('org_id', member.org_id)
        .maybeSingle();
      return NextResponse.json({ member: existing, applicant, already: true });
    }

    // Accepting is the last step of the pipeline: only an applicant holding an
    // offer is provisioned (blind screening also ends well before this stage).
    if (applicant.stage !== 'offer') {
      return NextResponse.json(
        { error: 'Only an applicant with an offer can be accepted.' },
        { status: 400 },
      );
    }

    if (!applicant.email) {
      return NextResponse.json(
        { error: 'Applicant has no email, cannot create an account to provision.' },
        { status: 400 },
      );
    }
    if (!isServerSupabaseConfigured()) {
      return NextResponse.json(
        { error: 'Server not configured for provisioning' },
        { status: 503 },
      );
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      /* optional body */
    }
    // ORG-3: only an executive provisions an executive; the tier must be one
    // the caller may assign (assignableTiers).
    const roleTier = resolveProvisionRoleTier(member, body);
    if (!roleTier.ok) {
      return NextResponse.json({ error: roleTier.error }, { status: roleTier.status });
    }
    const { role, tier } = roleTier;

    const service = getAdminClient();

    // Validate optional chart-slot references belong to this org.
    async function memberInOrg(mid) {
      if (!mid) return true;
      const { data } = await supabase
        .from('org_members')
        .select('id')
        .eq('id', mid)
        .eq('org_id', member.org_id)
        .maybeSingle();
      return !!data;
    }
    if (!(await memberInOrg(body?.reports_to))) {
      return NextResponse.json(
        { error: 'reports_to is not a member of your org' },
        { status: 400 },
      );
    }
    if (!(await memberInOrg(body?.mentor_member_id))) {
      return NextResponse.json({ error: 'mentor is not a member of your org' }, { status: 400 });
    }
    if (body?.team_id) {
      const { data: team } = await supabase
        .from('org_teams')
        .select('id')
        .eq('id', body.team_id)
        .eq('org_id', member.org_id)
        .maybeSingle();
      if (!team) return NextResponse.json({ error: 'team_id is not in your org' }, { status: 400 });
    }

    // ── 1) Create the account (unconfirmed — the person claims it later). ─────
    const { data: created, error: createErr } = await service.auth.admin.createUser({
      email: applicant.email,
      // Confirmed for Supabase so the set-password link and password sign-in
      // work; Ezana's own 6-digit check (profiles.email_verified) still runs
      // at first sign-in.
      email_confirm: true,
      user_metadata: { full_name: applicant.full_name, provisioned_org: member.org_id },
    });
    if (createErr || !created?.user?.id) {
      const msg = createErr?.message || '';
      if (/already|registered|exists/i.test(msg)) {
        return NextResponse.json(
          {
            error:
              'An account already exists for this email. Link it via an invite instead of auto-provisioning.',
          },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: 'Failed to create account' }, { status: 500 });
    }
    const newUserId = created.user.id;

    // ── 2) Create the org_members row and slot it into the chart. ────────────
    const insert = {
      org_id: member.org_id,
      user_id: newUserId,
      display_name: applicant.full_name,
      role,
      sub_role: defaultSubRole(role, tier),
      title: body?.title ? String(body.title).slice(0, 120) : null,
      team_id: body?.team_id || null,
      reports_to: body?.reports_to || null,
      cohort_id: applicant.cohort_id,
      lifecycle_status: 'onboarding',
      joined_at: new Date().toISOString(),
      is_active: true,
      mentor_member_id: body?.mentor_member_id || null,
    };
    if (tier) insert.tier = tier;

    const { data: newMember, error: memErr } = await service
      .from('org_members')
      .insert(insert)
      .select(MEMBER_SELECT)
      .single();
    if (memErr) {
      // Roll back the orphaned auth user so a retry is clean.
      await service.auth.admin.deleteUser(newUserId).catch(() => {});
      return NextResponse.json({ error: 'Failed to create member row' }, { status: 500 });
    }

    // ── 3) Link the applicant back + mark accepted. ──────────────────────────
    const { data: updatedApplicant } = await service
      .from('org_applicants')
      .update({ stage: 'accepted', provisioned_member_id: newMember.id })
      .eq('id', id)
      .eq('org_id', member.org_id)
      .select('*')
      .single();

    await logOrgAction(service, {
      orgId: member.org_id,
      actorId: member.user_id,
      action: 'applicant_provisioned',
      targetType: 'applicant',
      targetId: id,
      detail: { member_id: newMember.id, cohort_id: applicant.cohort_id, role },
    });

    const { data: org } = await service
      .from('organizations')
      .select('name, university_name')
      .eq('id', member.org_id)
      .maybeSingle();
    const welcomeEmail = await sendWelcomeEmail(service, {
      email: applicant.email,
      fullName: applicant.full_name,
      orgName: org?.university_name || org?.name,
    });

    return NextResponse.json({ member: newMember, applicant: updatedApplicant, welcomeEmail });
  },
  { requireAuth: true },
);
