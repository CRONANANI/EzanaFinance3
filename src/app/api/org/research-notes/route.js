import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getUserClient } from '@/lib/supabase';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { libraryTags } from '@/lib/tag-input';
import { embedViaSupabase, supaEmbedConfigured } from '@/lib/embeddings-gte';
import { librarySearch, buildEmbedText, sanitizeDocType } from './_shared';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/*
 * GET /api/org/research-notes
 *   ?q=&type[]=&sector[]=&status[]=&term[]=&author[]=&ticker[]=&sort=&include_drafts=
 * Hybrid library query: keyword + optional gte-small semantic re-rank, real
 * facet counts. Backwards compatible, the legacy `sector`/`pinned`/`tag`
 * single-value params still narrow the result, and the `notes` + `viewer` shape
 * is preserved for the existing consumer.
 */
export const GET = withApiGuard(
  async (request) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });

    const { searchParams } = new URL(request.url);

    const result = await librarySearch(supabase, member, searchParams, {
      embedFn: embedViaSupabase,
      embedConfigured: supaEmbedConfigured(),
    });
    if (result.error) return NextResponse.json({ error: result.error }, { status: 500 });

    // Legacy narrowing that predates the facet filters (single-value pills).
    let notes = result.notes;
    const legacyTicker = searchParams.get('ticker');
    const legacySector = searchParams.get('sector');
    const legacyTag = searchParams.get('tag');
    const pinnedOnly = searchParams.get('pinned') === '1';
    if (legacyTicker && !searchParams.getAll('ticker[]').length)
      notes = notes.filter((n) => (n.ticker || '').toUpperCase() === legacyTicker.toUpperCase());
    if (legacySector && !searchParams.getAll('sector[]').length)
      notes = notes.filter((n) => n.sector === legacySector);
    if (legacyTag) notes = notes.filter((n) => (n.tags || []).includes(legacyTag));
    if (pinnedOnly) notes = notes.filter((n) => n.pinned);

    return NextResponse.json({ ...result, notes });
  },
  { requireAuth: true },
);

/*
 * POST /api/org/research-notes, create a typed draft (or note). Embeds
 * title+abstract+body on write when Supabase embeddings are configured; falls
 * back to no vector (keyword-only search still works) otherwise.
 */
export const POST = withApiGuard(
  async (request) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const title = (body?.title || '').trim();
    const noteBody = (body?.body || '').trim();
    if (!title || !noteBody) {
      return NextResponse.json({ error: 'Title and body are required' }, { status: 400 });
    }

    const visibility = ['org', 'team', 'private'].includes(body?.visibility)
      ? body.visibility
      : 'org';
    /* Dec 6: the same rule as the editor's tag field: trimmed, bounded, no markup,
       case-insensitive duplicates dropped, at most twelve. */
    const tags = Array.isArray(body?.tags) ? libraryTags(body.tags.map((t) => String(t))) : [];
    const abstract = body?.abstract ? String(body.abstract).trim().slice(0, 800) : null;
    /* A note starts as a draft. Publishing goes through /publish and its checks. */
    const status = body?.status === 'under_review' ? 'under_review' : 'draft';
    const docType = sanitizeDocType(body?.doc_type);

    // Linked pitch: only a pitch of the same council, read with the member's
    // own client.
    let pitchId = null;
    if (body?.pitch_id) {
      const { data: pitch } = await supabase
        .from('org_pitches')
        .select('id')
        .eq('id', String(body.pitch_id))
        .eq('org_id', member.org_id)
        .maybeSingle();
      if (!pitch) return NextResponse.json({ error: 'Pitch not found' }, { status: 400 });
      pitchId = pitch.id;
    }

    // Author role snapshot, survives cohort rollover (analyst → alum, etc.).
    const roleSnapshot = member.role || null;

    const insert = {
      org_id: member.org_id,
      author_id: member.user_id,
      title: title.slice(0, 200),
      body: noteBody.slice(0, 20000),
      abstract,
      ticker: body?.ticker ? String(body.ticker).toUpperCase().slice(0, 12) : null,
      sector: body?.sector || null,
      tags,
      visibility,
      team_id: visibility === 'team' ? member.team_id || null : null,
      doc_type: docType,
      status,
      version: 1,
      term: body?.term ? String(body.term).slice(0, 40) : null,
      author_role_at_time: roleSnapshot,
      citations: body?.citations ? String(body.citations).slice(0, 4000) : null,
      pitch_id: pitchId,
      assignment_id: body?.assignment_id || null,
      position_id: body?.position_id || null,
    };

    // Embed on write (best-effort; degrade to null vector).
    if (supaEmbedConfigured()) {
      const vec = await embedViaSupabase(buildEmbedText(insert));
      if (Array.isArray(vec) && vec.length === 384) insert.embedding = JSON.stringify(vec);
    }

    const { data, error } = await supabase
      .from('org_research_notes')
      .insert(insert)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const { embedding, ...clean } = data;
    return NextResponse.json({ note: clean });
  },
  { requireAuth: true },
);
