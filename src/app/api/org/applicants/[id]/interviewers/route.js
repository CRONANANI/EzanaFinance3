/**
 * /api/org/applicants/:id/interviewers, for executives and portfolio managers.
 *   GET                      who is assigned, and who could be
 *   PUT { member_ids: [] }   sets the list. Members of the same council only.
 * Being assigned is what lets someone else read and score this applicant.
 */
import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getAdminClient, getUserClient } from '@/lib/supabase';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { isRecruiter } from '@/lib/org-interviewers';
import { logOrgAction } from '@/lib/org-audit';
import { isValidUuid } from '@/lib/uuid';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const no = (error, status) => NextResponse.json({ error }, { status });
const NOT_READY = 'Assigning interviewers is not switched on yet.';
const notReady = (e) => ['42P01', 'PGRST205'].includes(e?.code);

async function open(context) {
  const supabase = getUserClient();
  const member = await getCurrentOrgMember(supabase);
  if (!isRecruiter(member)) return { refused: no('Manager role required', 403) };
  const { id } = (await context?.params) || {};
  if (!isValidUuid(id)) return { refused: no('Applicant not found', 404) };
  /* The member's own client: an applicant of another council is not there. */
  const { data } = await supabase
    .from('org_applicants')
    .select('id')
    .eq('id', id)
    .eq('org_id', member.org_id)
    .maybeSingle();
  if (!data) return { refused: no('Applicant not found', 404) };
  const { data: roster, error } = await supabase
    .from('org_members')
    .select('id, display_name, role')
    .eq('org_id', member.org_id)
    .eq('is_active', true)
    .order('display_name');
  if (error) return { refused: no('Could not load the council.', 500) };
  return { member, id, roster: roster || [], admin: getAdminClient() };
}

const current = (admin, orgId, id) =>
  admin
    .from('org_applicant_interviewers')
    .select('member_id')
    .eq('org_id', orgId)
    .eq('applicant_id', id);

export const GET = withApiGuard(async (request, user, context) => {
  const s = await open(context);
  if (s.refused) return s.refused;
  const { data, error } = await current(s.admin, s.member.org_id, s.id);
  if (error) return notReady(error) ? no(NOT_READY, 503) : no('Could not load interviewers.', 500);
  return NextResponse.json({
    assigned: data.map((r) => r.member_id),
    members: s.roster.map((m) => ({
      id: m.id,
      name: m.display_name || 'Member',
      manager: isRecruiter(m),
    })),
  });
});

export const PUT = withApiGuard(async (request, user, context) => {
  const s = await open(context);
  if (s.refused) return s.refused;
  const body = await request.json().catch(() => ({}));
  const known = new Set(s.roster.map((m) => m.id));
  const want = Array.isArray(body.member_ids) ? [...new Set(body.member_ids)] : null;
  if (!want || want.length > 20 || want.some((m) => !known.has(m)))
    return no('Choose active members of your council.', 400);
  const { data, error } = await current(s.admin, s.member.org_id, s.id);
  if (error) return notReady(error) ? no(NOT_READY, 503) : no('Could not load interviewers.', 500);
  const have = data.map((r) => r.member_id);
  const add = want.filter((m) => !have.includes(m));
  const drop = have.filter((m) => !want.includes(m));
  if (add.length) {
    const { error: e } = await s.admin.from('org_applicant_interviewers').insert(
      add.map((m) => ({
        applicant_id: s.id,
        member_id: m,
        org_id: s.member.org_id,
        assigned_by: s.member.id,
      })),
    );
    if (e) return no('The change was not saved.', 500);
  }
  if (drop.length) {
    const { error: e } = await s.admin
      .from('org_applicant_interviewers')
      .delete()
      .eq('org_id', s.member.org_id)
      .eq('applicant_id', s.id)
      .in('member_id', drop);
    if (e) return no('The change was not saved.', 500);
  }
  if (add.length || drop.length)
    await logOrgAction(s.admin, {
      orgId: s.member.org_id,
      actorId: s.member.user_id,
      action: 'interviewers_changed',
      targetType: 'applicant',
      targetId: s.id,
      detail: { added: add, removed: drop },
    });
  return NextResponse.json({ ok: true, assigned: want });
});
