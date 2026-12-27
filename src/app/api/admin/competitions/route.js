import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { scoreCompetition } from '@/lib/competition-scoring';
import { withAdmin } from '@/lib/admin/guard';

export { scoreCompetition };

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/admin/competitions: create an upcoming competition. People only
 * (competitions.manage).
 */
export const POST = withAdmin('competitions.create', async (request, { audit }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body?.name || !body?.starts_at || !body?.ends_at) {
    return NextResponse.json({ error: 'name, starts_at, ends_at required' }, { status: 400 });
  }

  const supabase = getAdminClient();

  const insertRow = {
    name: body.name,
    description: body.description || null,
    starts_at: body.starts_at,
    ends_at: body.ends_at,
    rules: body.rules || {},
    starting_balance: body.starting_balance || 100000,
    elo_top1pct_award: body.elo_top1pct_award ?? 500,
    elo_top10pct_award: body.elo_top10pct_award ?? 200,
    elo_bottom25pct_penalty: body.elo_bottom25pct_penalty ?? -50,
    status: 'upcoming',
  };

  const { data: created, error } = await supabase
    .from('competitions')
    .insert(insertRow)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  audit.target(created?.id);
  return NextResponse.json({ success: true, competition: created });
});

/**
 * PATCH /api/admin/competitions { competition_id, action: activate | score | cancel }.
 * A person with competitions.manage, or the competitions service (activate and score only).
 * The daily schedule does not come through here: /api/cron/competition-scorer runs it.
 */
export const PATCH = withAdmin('competitions.update', async (request, { actor, audit }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const competitionId = body?.competition_id;
  const action = body?.action;
  audit.target(competitionId, { action });
  if (!competitionId || !['activate', 'score', 'cancel'].includes(action)) {
    return NextResponse.json(
      { error: 'competition_id and valid action required' },
      { status: 400 },
    );
  }

  /* The service keeps the calendar moving; ending a competition is a person's decision. */
  if (actor.service && action === 'cancel') {
    audit.reason('person_required');
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const supabase = getAdminClient();
  const { data: comp, error: fetchErr } = await supabase
    .from('competitions')
    .select('*')
    .eq('id', competitionId)
    .maybeSingle();

  if (fetchErr || !comp) {
    return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
  }

  if (action === 'activate') {
    if (comp.status !== 'upcoming') {
      return NextResponse.json(
        { error: `Cannot activate: status is ${comp.status}` },
        { status: 409 },
      );
    }
    const { error } = await supabase
      .from('competitions')
      .update({ status: 'active' })
      .eq('id', competitionId);
    if (error) return NextResponse.json({ error: 'Could not activate' }, { status: 500 });
    return NextResponse.json({ success: true, status: 'active' });
  }

  if (action === 'cancel') {
    if (comp.status === 'scored') {
      return NextResponse.json({ error: 'Cannot cancel a scored competition' }, { status: 409 });
    }
    const { error } = await supabase
      .from('competitions')
      .update({ status: 'cancelled' })
      .eq('id', competitionId);
    if (error) return NextResponse.json({ error: 'Could not cancel' }, { status: 500 });
    return NextResponse.json({ success: true, status: 'cancelled' });
  }

  if (action === 'score') {
    if (!['active', 'ended', 'score_failed', 'scoring'].includes(comp.status)) {
      return NextResponse.json(
        { error: `Cannot score: status is ${comp.status}` },
        { status: 409 },
      );
    }
    /* The claim inside scoreCompetition decides: a competition already
       being scored (and not stale) is refused, never scored twice. */
    const result = await scoreCompetition(supabase, comp);
    if (result.skipped) {
      return NextResponse.json({ error: 'Scoring already in progress or done' }, { status: 409 });
    }
    return NextResponse.json({ success: true, ...result });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
});
