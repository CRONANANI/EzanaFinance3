import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getAdminClient } from '@/lib/supabase';
import { validateTransition } from '@/lib/org-pitch-state-machine';
import {
  getPitchContext,
  fetchPitchRaw,
  fetchPitchDetail,
  applyStageTransitionDb,
} from '@/lib/org-pitch-api-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = withApiGuard(
  async (request, user, context) => {
    const params = context?.params ?? {};
    const { supabase, viewer, orgId } = await getPitchContext();
    if (!orgId) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });

    const pitch = await fetchPitchRaw(supabase, orgId, params.pitchId);
    if (!pitch) return NextResponse.json({ error: 'Pitch not found' }, { status: 404 });

    const body = await request.json();
    const toStage = body.to_stage;
    if (!toStage) return NextResponse.json({ error: 'to_stage required' }, { status: 400 });

    /* Closing a held position is the one move made here. Every other stage goes through
       /advance, which checks its gates; there is no second way in. */
    if (toStage !== 'exited') {
      return NextResponse.json(
        { error: 'Use Advance or Reject. A stage cannot be set directly.' },
        { status: 409 },
      );
    }

    const validation = validateTransition(pitch, toStage, { viewer, note: body.note });
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error, gate: validation.gate }, { status: 400 });
    }

    const targetStage = toStage;
    // validateTransition above is the authorization (role + state machine). Analysts
    // may move their own pitch, but org_pitches' workflow columns are guarded in
    // the DB (ORG-8), so the validated write runs on the service-role client,
    // scoped to orgId + pitch.id.
    const result = await applyStageTransitionDb(getAdminClient(), orgId, pitch, targetStage, {
      actorId: viewer.id,
      note: body.note,
    });
    if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });

    const detail = await fetchPitchDetail(supabase, orgId, pitch.id, {
      viewerMemberId: viewer?.id,
    });
    return NextResponse.json({ pitch: detail });
  },
  { requireAuth: true },
);
