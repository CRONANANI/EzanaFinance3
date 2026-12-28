import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getUserClient } from '@/lib/supabase';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { applicantScope, assignedApplicantIds, mayOpenApplicant } from '@/lib/org-interviewers';
import { RUBRIC_CRITERIA, scoresView } from '../../ats-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function resolveParams(context) {
  return (await context?.params) || {};
}

/* GET /api/org/applicants/:id/scores — the rubric panel.
   ANTI-ANCHORING (enforced HERE, never in the UI): a viewer cannot read another
   interviewer's per-criterion scores or notes until (a) that interviewer has
   submitted AND (b) the viewer has submitted their OWN scores. Aggregate ★ and
   "who's in" counts are always shown so the board stays useful. */
export const GET = withApiGuard(
  async (request, user, context) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    const { id } = await resolveParams(context);

    const scope = await applicantScope(supabase, member);
    if (!mayOpenApplicant(scope, id))
      return NextResponse.json({ error: 'Applicant not found' }, { status: 404 });
    const { data: applicant } = await scope.db
      .from('org_applicants')
      .select('id')
      .eq('id', id)
      .eq('org_id', member.org_id)
      .maybeSingle();
    if (!applicant) return NextResponse.json({ error: 'Applicant not found' }, { status: 404 });

    const { data: rows, error } = await scope.db
      .from('org_applicant_scores')
      .select('interviewer_id, criterion, score, weight, notes, submitted_at')
      .eq('org_id', member.org_id)
      .eq('applicant_id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const all = rows || [];
    // Resolve interviewer display names.
    const interviewerIds = [...new Set(all.map((r) => r.interviewer_id))];
    let nameById = new Map();
    if (interviewerIds.length > 0) {
      const { data: mem } = await supabase
        .from('org_members')
        .select('id, display_name')
        .in('id', interviewerIds);
      nameById = new Map((mem || []).map((m) => [m.id, m.display_name]));
    }

    /* A recruiter who is also assigned as an interviewer scores first, like any interviewer. */
    const reviewer =
      scope.recruiter && !(await assignedApplicantIds(member, scope.db)).includes(id);
    return NextResponse.json(
      scoresView(all, { memberId: member.id, role: reviewer ? 'executive' : 'analyst', nameById }),
    );
  },
  { requireAuth: true },
);

/* POST /api/org/applicants/:id/scores — save or submit the viewer's own rubric.
   The viewer scores independently as interviewer_id = their member id. Passing
   submit:true stamps submitted_at (which unlocks their read of peers' notes). */
export const POST = withApiGuard(
  async (request, user, context) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    const { id } = await resolveParams(context);

    const scope = await applicantScope(supabase, member);
    if (!mayOpenApplicant(scope, id))
      return NextResponse.json({ error: 'Applicant not found' }, { status: 404 });
    const { data: applicant } = await scope.db
      .from('org_applicants')
      .select('id, org_id')
      .eq('id', id)
      .eq('org_id', member.org_id)
      .maybeSingle();
    if (!applicant) return NextResponse.json({ error: 'Applicant not found' }, { status: 404 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    const scores = Array.isArray(body?.scores) ? body.scores : [];
    if (scores.length === 0) {
      return NextResponse.json({ error: 'scores array required' }, { status: 400 });
    }
    const submit = body?.submit === true;
    const submittedAt = submit ? new Date().toISOString() : null;

    const upserts = [];
    for (const s of scores) {
      if (!RUBRIC_CRITERIA.includes(s?.criterion)) {
        return NextResponse.json({ error: `Invalid criterion: ${s?.criterion}` }, { status: 400 });
      }
      const score = Number(s?.score);
      if (!Number.isFinite(score) || score < 0 || score > 5) {
        return NextResponse.json({ error: 'score must be between 0 and 5' }, { status: 400 });
      }
      const row = {
        org_id: member.org_id,
        applicant_id: id,
        interviewer_id: member.id,
        criterion: s.criterion,
        score,
        weight: Number.isFinite(Number(s?.weight)) ? Number(s.weight) : 1,
        notes: s?.notes ? String(s.notes).slice(0, 2000) : null,
      };
      if (submit) row.submitted_at = submittedAt;
      upserts.push(row);
    }

    /* A submitted rubric is final: the others may already have been shown to this person. */
    const { count: done, error: doneError } = await scope.db
      .from('org_applicant_scores')
      .select('id', { count: 'exact', head: true })
      .eq('org_id', member.org_id)
      .eq('applicant_id', id)
      .eq('interviewer_id', member.id)
      .not('submitted_at', 'is', null);
    if (doneError) return NextResponse.json({ error: 'Could not save' }, { status: 500 });
    if (done) return NextResponse.json({ error: 'Your rubric is submitted.' }, { status: 409 });

    const { error } = await scope.db
      .from('org_applicant_scores')
      .upsert(upserts, { onConflict: 'applicant_id,interviewer_id,criterion' });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true, submitted: submit });
  },
  { requireAuth: true },
);
