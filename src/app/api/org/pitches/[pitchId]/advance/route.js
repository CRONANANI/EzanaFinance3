import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getAdminClient } from '@/lib/supabase';
import {
  getPitchContext,
  fetchPitchRaw,
  fetchPitchDetail,
  loadVoteBasis,
} from '@/lib/org-pitch-api-helpers';
import { decisionBlocker, ruleRefusal } from '@/lib/pitch/vote-rules';
import { STAGE_CONFIG, canAdvanceStage, canOverrideStage } from '@/lib/pitch/stage-config';
import { evaluateGates, allGatesPass } from '@/lib/pitch/gates';
import { buildGateContext } from '@/lib/pitch/gate-context';
import { sealGates } from '@/lib/pitch/ballot-privacy';
import { applyTransitionSideEffects } from '@/lib/pitch/side-effects';
import { notifyStageChange } from '@/lib/org-pitch-notifications';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const OVERRIDE_MIN_CHARS = 20;

/**
 * POST /api/org/pitches/[pitchId]/advance
 * Re-computes every gate for the pitch's CURRENT stage from the DB, then moves
 * it to the configured next stage (or to 'rejected' when body.reject is set).
 * Writes an immutable org_pitch_stage_transition with the full gate snapshot.
 */
export const POST = withApiGuard(
  async (request, user, context) => {
    const params = context?.params ?? {};
    const { supabase, viewer, member, orgId } = await getPitchContext();
    if (!orgId || !viewer)
      return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    // Authorization keys off the fine-grained tier, not just the coarse role.
    const actor = { ...viewer, tier: member?.tier || null };

    const pitch = await fetchPitchRaw(supabase, orgId, params.pitchId);
    if (!pitch) return NextResponse.json({ error: 'Pitch not found' }, { status: 404 });

    let body;
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const fromStage = pitch.stage;

    // Reject is a terminal side-exit, not a forward advance.
    if (body.reject) {
      if (!canAdvanceStage(fromStage, actor)) {
        return NextResponse.json({ error: 'Your role cannot move this pitch.' }, { status: 403 });
      }
      const blocked = decisionBlocker('rejected', await loadVoteBasis(orgId, pitch));
      if (blocked) return NextResponse.json({ error: blocked }, { status: 409 });
      const nowIso = new Date().toISOString();
      // canAdvanceStage above authorizes this (tier-based, so the actor may not
      // be a manager); workflow columns are DB-guarded (ORG-8) -> service role.
      const { error: rejErr } = await getAdminClient()
        .from('org_pitches')
        .update({
          stage: 'rejected',
          status: 'rejected',
          decision: 'rejected',
          decision_at: nowIso,
          stage_entered_at: nowIso,
          archived_at: nowIso,
          archive_reason: (body.note || '').trim() || null,
        })
        .eq('org_id', orgId)
        .eq('id', pitch.id);
      if (rejErr)
        return NextResponse.json(
          { error: ruleRefusal(rejErr) || 'Could not reject the pitch' },
          { status: ruleRefusal(rejErr) ? 409 : 500 },
        );
      /* Recorded once it has happened, by the server. */
      await getAdminClient().from('org_pitch_stage_transition').insert({
        pitch_id: pitch.id,
        org_id: orgId,
        from_stage: fromStage,
        to_stage: 'rejected',
        actor_member_id: viewer.id,
        gate_snapshot: [],
      });
      const detail = await fetchPitchDetail(supabase, orgId, pitch.id, {
        viewerMemberId: viewer?.id,
      });
      return NextResponse.json({ pitch: detail });
    }

    const cfg = STAGE_CONFIG[fromStage];
    if (!cfg) {
      return NextResponse.json({ error: `Stage ${fromStage} cannot advance.` }, { status: 400 });
    }

    // Role gate: enforced regardless of what the client posts.
    if (!canAdvanceStage(fromStage, actor)) {
      return NextResponse.json({ error: 'Your role cannot advance this pitch.' }, { status: 403 });
    }

    // Recompute every gate from the DB.
    const ctx = await buildGateContext(supabase, orgId, pitch);
    const gateResults = evaluateGates(fromStage, pitch, ctx);
    const passed = allGatesPass(gateResults);

    let override = false;
    if (!passed) {
      const wantsOverride = Boolean(body.override);
      const reason = (body.override_reason || '').trim();
      if (!wantsOverride) {
        return NextResponse.json(
          {
            error: 'Gates failing',
            // A blind vote that is still open never says which way it leans.
            gates: (ctx.ballotsSealed ? sealGates(gateResults) : gateResults).filter(
              (g) => g.status !== 'pass',
            ),
          },
          { status: 422 },
        );
      }
      // ic_vote is NEVER overridable: overrideRoles is []. This blocks the CIO too.
      if (!canOverrideStage(fromStage, actor)) {
        return NextResponse.json({ error: 'This stage cannot be overridden.' }, { status: 403 });
      }
      if (reason.length < OVERRIDE_MIN_CHARS) {
        return NextResponse.json(
          { error: `Override reason must be at least ${OVERRIDE_MIN_CHARS} characters.` },
          { status: 400 },
        );
      }
      override = true;
    }

    const toStage = cfg.next;

    // Side effects on transition (spec §3.3, minimal set).
    const updates = { stage: toStage, stage_entered_at: new Date().toISOString() };
    if (toStage === 'approved') {
      updates.decision = 'accepted';
      updates.decision_at = new Date().toISOString();
    }
    if (toStage === 'in_portfolio') updates.status = 'accepted';

    // Authorized by canAdvanceStage + the recomputed gates above; the actor may
    // hold an advancing tier without a manager role, and workflow columns are
    // DB-guarded (ORG-8), so the write runs on the service-role client.
    const admin = getAdminClient();
    const { error: updErr } = await admin
      .from('org_pitches')
      .update(updates)
      .eq('org_id', orgId)
      .eq('id', pitch.id);
    if (updErr)
      return NextResponse.json(
        { error: ruleRefusal(updErr) || 'Could not move the pitch' },
        { status: ruleRefusal(updErr) ? 409 : 500 },
      );

    // Append-only transition with the full immutable gate snapshot, once the move has happened.
    const { error: transErr } = await admin.from('org_pitch_stage_transition').insert({
      pitch_id: pitch.id,
      org_id: orgId,
      from_stage: fromStage,
      to_stage: toStage,
      actor_member_id: viewer.id,
      gate_snapshot: gateResults,
      override,
      override_reason: override ? (body.override_reason || '').trim() : null,
    });
    if (transErr) console.error('[pitch-transition]', transErr.message);

    // Side effects (spec §3.3): best-effort, never rolls back the transition.
    await applyTransitionSideEffects(admin, orgId, pitch, fromStage, toStage, actor);

    // Notify the stage's audience (best-effort; never fails the request).
    try {
      await notifyStageChange(admin, orgId, pitch.id, toStage, viewer.id);
    } catch {
      /* notifications are best-effort */
    }

    const detail = await fetchPitchDetail(supabase, orgId, pitch.id, {
      viewerMemberId: viewer?.id,
    });
    return NextResponse.json({ pitch: detail, from: fromStage, to: toStage, override });
  },
  { requireAuth: true },
);
