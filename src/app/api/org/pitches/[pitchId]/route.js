import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { isThesisFrozen } from '@/lib/pitch/stages';
import {
  getPitchContext,
  fetchPitchRaw,
  fetchPitchDetail,
  patchPitch,
} from '@/lib/org-pitch-api-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MANAGER_FIELDS = ['position_size_pct', 'last_reaffirmed_at'];

export const GET = withApiGuard(
  async (request, user, context) => {
    const params = context?.params ?? {};
    const { supabase, viewer, orgId } = await getPitchContext();
    if (!orgId) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });

    const pitch = await fetchPitchDetail(supabase, orgId, params.pitchId, {
      viewerMemberId: viewer?.id,
    });
    if (!pitch) return NextResponse.json({ error: 'Pitch not found' }, { status: 404 });
    return NextResponse.json({ pitch });
  },
  { requireAuth: true },
);

export const PATCH = withApiGuard(
  async (request, user, context) => {
    const params = context?.params ?? {};
    const { supabase, viewer, orgId } = await getPitchContext();
    if (!orgId) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });

    const pitch = await fetchPitchRaw(supabase, orgId, params.pitchId);
    if (!pitch) return NextResponse.json({ error: 'Pitch not found' }, { status: 404 });

    // The thesis freezes at cross_desk_review: cross-desk PMs and the IC vote
    // on a thesis that cannot change. Post-freeze edits go via Request Changes.
    if (isThesisFrozen(pitch.stage)) {
      return NextResponse.json(
        { error: 'The thesis is frozen from Cross-Desk Review onward.' },
        { status: 400 },
      );
    }

    const body = await request.json();
    /* The research is the author's. Portfolio managers and executives set the size and
       reaffirm the pitch; anything else goes through a comment or Request Changes. */
    const isAuthor = pitch.analyst_member_id === viewer.id;
    if (!isAuthor && viewer.role === 'analyst') {
      return NextResponse.json({ error: 'Only the authoring analyst can edit' }, { status: 403 });
    }
    if (!isAuthor && Object.keys(body || {}).some((k) => !MANAGER_FIELDS.includes(k))) {
      return NextResponse.json(
        { error: 'Only the author can change the research. Comment or request changes instead.' },
        { status: 403 },
      );
    }
    const patch = {};
    for (const key of [
      'thesis_short',
      'thesis_full',
      'why_now',
      'variant_perception',
      // The Deep Dive gate checks this field, so the edit path must accept it.
      'falsification',
      'sector',
      'catalysts',
      'risks',
      'catalyst_date',
      'target_price',
      'expected_return_pct',
      'time_horizon',
      'valuation_method',
      'valuation_bull',
      'valuation_base',
      'valuation_bear',
      'conviction_level',
      'position_size_pct',
      'last_reaffirmed_at',
    ]) {
      if (body[key] !== undefined) patch[key] = body[key];
    }

    const result = await patchPitch(supabase, orgId, pitch.id, patch);
    if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });

    const detail = await fetchPitchDetail(supabase, orgId, pitch.id, {
      viewerMemberId: viewer?.id,
    });
    return NextResponse.json({ pitch: detail });
  },
  { requireAuth: true },
);
