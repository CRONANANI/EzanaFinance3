/**
 * Bulk organization invites (Dec 6 2026): the logic behind POST /api/org/invites/batch.
 * Every recipient goes through the same rules as the single invite route (format, the
 * organization's email domain, role limits enforced by the route, team and cohort scope
 * checked once), and each gets its own result, so a partial failure is reported exactly:
 *
 *   invited           the invite was created and the email accepted by the provider
 *   delivery_failed   the invite was created but the email was not sent (the link is returned)
 *   already_invited   a pending, unexpired invite for this address already exists
 *   already_member    the address belongs to an active member of this organization
 *   invalid           not a valid email address
 *   unauthorized      outside the organization's email domain
 *   duplicate         listed twice in this request (the first is processed)
 *   failed            the invite could not be created
 *
 * "already_member" only says the address is in this organization; nothing here reveals
 * whether an address has an Ezana account. Each created invite is audit-logged like a single
 * one. Recipients are processed one at a time on the server, bounded by INVITE_BATCH_MAX.
 */
import { logOrgAction } from '@/lib/org-audit';
import { inviteLink, sendOrgInviteEmail } from '@/lib/org-invites';

export const INVITE_BATCH_MAX = 25;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const INVITE_RESULT_LABEL = {
  invited: 'Invited',
  delivery_failed: 'Invite created, email not sent',
  already_invited: 'Already invited',
  already_member: 'Already a member',
  invalid: 'Not a valid email',
  unauthorized: 'Outside the email domain',
  duplicate: 'Listed twice',
  failed: 'Could not be created',
};

/** Normalize and classify the addresses before any write. */
export function planInviteBatch(rawEmails = [], { domain } = {}) {
  const d = String(domain || '').toLowerCase();
  const seen = new Set();
  const results = [];
  const candidates = [];
  for (const raw of rawEmails) {
    const email = String(raw ?? '')
      .trim()
      .toLowerCase();
    if (!email) continue;
    if (seen.has(email)) {
      results.push({ email, status: 'duplicate' });
      continue;
    }
    seen.add(email);
    if (email.length > 254 || !EMAIL.test(email)) results.push({ email, status: 'invalid' });
    else if (d && !email.endsWith(`@${d}`))
      results.push({ email, status: 'unauthorized', message: `Email must end in @${d}` });
    else candidates.push(email);
  }
  return { results, candidates };
}

/**
 * Create the invites. ctx: { service, resendClient, member, org, role, subRole, teamId,
 * cohortId, canInvite, now }. Returns { results, summary } with one result per address, in
 * the order given.
 */
export async function runInviteBatch(ctx, rawEmails) {
  const { service, resendClient, member, org, role, subRole, teamId, cohortId, canInvite } = ctx;
  const now = ctx.now ?? Date.now();
  const order = [];
  for (const raw of rawEmails) {
    const e = String(raw ?? '')
      .trim()
      .toLowerCase();
    if (e) order.push(e);
  }
  const { results, candidates } = planInviteBatch(rawEmails, { domain: org?.email_domain });
  /* The result for each address's first listing; later listings are "duplicate". */
  const byEmail = new Map();
  const push = (r) => {
    if (r.status !== 'duplicate' && !byEmail.has(r.email)) byEmail.set(r.email, r);
  };
  results.forEach(push);

  let open = candidates;
  if (open.length) {
    /* Pending, unexpired invites for these addresses in this organization. */
    const { data: pending } = await service
      .from('org_invites')
      .select('email, expires_at')
      .eq('org_id', member.org_id)
      .eq('status', 'pending')
      .in('email', open);
    const invited = new Set(
      (pending || [])
        .filter((p) => !p.expires_at || Date.parse(p.expires_at) > now)
        .map((p) => String(p.email).toLowerCase()),
    );
    /* Active members of this organization with these addresses. */
    const { data: profs } = await service.from('profiles').select('id, email').in('email', open);
    const idToEmail = new Map((profs || []).map((p) => [p.id, String(p.email).toLowerCase()]));
    let memberEmails = new Set();
    if (idToEmail.size) {
      const { data: rows } = await service
        .from('org_members')
        .select('user_id')
        .eq('org_id', member.org_id)
        .eq('is_active', true)
        .in('user_id', [...idToEmail.keys()]);
      memberEmails = new Set((rows || []).map((r) => idToEmail.get(r.user_id)).filter(Boolean));
    }
    const next = [];
    for (const email of open) {
      if (memberEmails.has(email)) push({ email, status: 'already_member' });
      else if (invited.has(email)) push({ email, status: 'already_invited' });
      else next.push(email);
    }
    open = next;
  }

  for (const email of open) {
    const { data: invite, error } = await service
      .from('org_invites')
      .insert({
        org_id: member.org_id,
        email,
        role,
        sub_role: subRole ?? null,
        team_id: teamId || null,
        cohort_id: cohortId || null,
        status: 'pending',
        invited_by: member.user_id,
        can_invite: canInvite === true,
      })
      .select(
        'id, email, role, sub_role, team_id, cohort_id, token, status, created_at, expires_at, can_invite, invited_by',
      )
      .single();
    if (error || !invite) {
      push({ email, status: 'failed' });
      continue;
    }
    await logOrgAction(service, {
      orgId: member.org_id,
      actorId: member.user_id,
      action: 'member_invited',
      targetType: 'invite',
      targetId: invite.id,
      detail: { email, role, can_invite: canInvite === true, batch: true },
    });
    const link = inviteLink(invite.token);
    const sent = await sendOrgInviteEmail(resendClient, {
      email,
      orgName: org?.name || null,
      role,
      link,
    });
    push({ email, status: sent ? 'invited' : 'delivery_failed', invite, link });
  }

  /* One result per listed address, in the order given (a repeat gets its own "duplicate"). */
  const seen = new Set();
  const ordered = order.map((email) => {
    if (seen.has(email)) return { email, status: 'duplicate' };
    seen.add(email);
    return byEmail.get(email) || { email, status: 'failed' };
  });
  const summary = ordered.reduce(
    (acc, r) => ({ ...acc, [r.status]: (acc[r.status] || 0) + 1 }),
    {},
  );
  return { results: ordered, summary };
}
