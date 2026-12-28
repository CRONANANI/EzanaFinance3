import { NextResponse } from 'next/server';
import { libraryTags } from '@/lib/tag-input';
import { withApiGuard } from '@/lib/api-guard';
import { getUserClient } from '@/lib/supabase';
import { getCurrentOrgMember, assertOrgRole } from '@/lib/org-trading-server';
import { embedViaSupabase, supaEmbedConfigured } from '@/lib/embeddings-gte';
import { MANAGER_ROLES, buildEmbedText, sanitizeDocType, attachAuthors } from '../_shared';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CONTENT = [
  'title',
  'body',
  'abstract',
  'ticker',
  'sector',
  'term',
  'citations',
  'doc_type',
  'tags',
  'visibility',
  'pitch_id',
];

async function resolveParams(context) {
  return (await context?.params) || {};
}

export const GET = withApiGuard(
  async (request, user, context) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    const { id } = await resolveParams(context);

    const { data, error } = await supabase
      .from('org_research_notes')
      .select('*')
      .eq('id', id)
      .eq('org_id', member.org_id)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const { embedding, ...clean } = data;
    const [withAuthor] = await attachAuthors(supabase, member.org_id, [clean]);

    // Resolve the doc this one was superseded by (stays readable, never hidden).
    let supersededBy = null;
    if (data.superseded_by) {
      const { data: sup } = await supabase
        .from('org_research_notes')
        .select('id, title, version, created_at')
        .eq('id', data.superseded_by)
        .maybeSingle();
      supersededBy = sup || null;
    }

    return NextResponse.json({
      note: withAuthor,
      supersededBy,
      viewer: {
        userId: member.user_id,
        role: member.role,
        canManage: assertOrgRole(member, MANAGER_ROLES),
      },
    });
  },
  { requireAuth: true },
);

export const PATCH = withApiGuard(
  async (request, user, context) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    const { id } = await resolveParams(context);

    const { data: note } = await supabase
      .from('org_research_notes')
      .select('*')
      .eq('id', id)
      .eq('org_id', member.org_id)
      .maybeSingle();
    if (!note) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const isAuthor = note.author_id === member.user_id;
    const isManager = assertOrgRole(member, MANAGER_ROLES);
    if (!isAuthor && !isManager) {
      return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    /* The words are the author's. A manager comments, raises a review block or sends the note
       back; nobody else rewrites it (docs/security/sql/6_COUNCIL_GOVERNANCE.md). */
    if (!isAuthor && CONTENT.some((k) => k in body)) {
      return NextResponse.json(
        { error: 'Only the author can change this. Leave a comment or send it back to draft.' },
        { status: 403 },
      );
    }
    if (
      isAuthor &&
      ['superseded', 'archived'].includes(note.status) &&
      CONTENT.some((k) => k in body)
    ) {
      return NextResponse.json(
        { error: 'Archived and superseded research is not edited.' },
        { status: 409 },
      );
    }

    const update = { updated_at: new Date().toISOString() };
    // Managers may pin/unpin any note; exemplar flag is manager-only (→ Learning Center).
    if ('pinned' in body) update.pinned = !!body.pinned;
    if ('is_exemplar' in body && isManager) update.is_exemplar = !!body.is_exemplar;
    // Review-workflow transitions only. Publishing goes through /publish (gated);
    // superseding through /supersede. Here we only allow the draft↔review hop.
    if ('status' in body && ['draft', 'under_review'].includes(body.status)) {
      /* Approved research keeps its approval: it is revised as a new version, or archived. */
      if (!['draft', 'under_review'].includes(note.status))
        return NextResponse.json(
          { error: 'Approved research does not go back to draft. Edit it as a new version.' },
          { status: 409 },
        );
      update.status = body.status;
    }

    let contentChanged = false;
    if (isAuthor) {
      if ('title' in body) {
        update.title = String(body.title).slice(0, 200);
        contentChanged = true;
      }
      if ('body' in body) {
        update.body = String(body.body).slice(0, 20000);
        contentChanged = true;
      }
      if ('abstract' in body) {
        update.abstract = body.abstract ? String(body.abstract).trim().slice(0, 800) : null;
        contentChanged = true;
      }
      if ('ticker' in body)
        update.ticker = body.ticker ? String(body.ticker).toUpperCase().slice(0, 12) : null;
      if ('sector' in body) update.sector = body.sector || null;
      if ('term' in body) update.term = body.term ? String(body.term).slice(0, 40) : null;
      if ('citations' in body)
        update.citations = body.citations ? String(body.citations).slice(0, 4000) : null;
      if ('doc_type' in body) update.doc_type = sanitizeDocType(body.doc_type);
      if ('tags' in body && Array.isArray(body.tags))
        update.tags = libraryTags(body.tags.map((t) => String(t)));
      if ('visibility' in body && ['org', 'team', 'private'].includes(body.visibility))
        update.visibility = body.visibility;
      // Linked pitch: only a pitch of the same council (read with the member's
      // own client, so a pitch they cannot see cannot be linked).
      if ('pitch_id' in body) {
        if (!body.pitch_id) {
          update.pitch_id = null;
        } else {
          const { data: pitch } = await supabase
            .from('org_pitches')
            .select('id')
            .eq('id', String(body.pitch_id))
            .eq('org_id', member.org_id)
            .maybeSingle();
          if (!pitch) return NextResponse.json({ error: 'Pitch not found' }, { status: 400 });
          update.pitch_id = pitch.id;
        }
      }
    }

    // Snapshot the pre-edit version before mutating content, then bump version.
    if (contentChanged) {
      const { error: keepError } = await supabase.from('org_research_versions').insert({
        note_id: note.id,
        org_id: note.org_id,
        version: note.version || 1,
        title: note.title,
        body: note.body,
        abstract: note.abstract,
        edited_by: member.user_id,
      });
      /* No copy, no edit: the history is never missing a version. */
      if (keepError && keepError.code !== '23505' /* already kept */)
        return NextResponse.json(
          { error: 'The previous version could not be kept, so nothing was changed. Try again.' },
          { status: 500 },
        );
      update.version = (note.version || 1) + 1;

      // Re-embed on content change (best-effort).
      if (supaEmbedConfigured()) {
        const merged = {
          title: update.title ?? note.title,
          abstract: update.abstract ?? note.abstract,
          body: update.body ?? note.body,
        };
        const vec = await embedViaSupabase(buildEmbedText(merged));
        if (Array.isArray(vec) && vec.length === 384) update.embedding = JSON.stringify(vec);
      }
    }

    const { data, error } = await supabase
      .from('org_research_notes')
      .update(update)
      .eq('id', id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const { embedding, ...clean } = data;
    return NextResponse.json({ note: clean });
  },
  { requireAuth: true },
);

export const DELETE = withApiGuard(
  async (request, user, context) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    const { id } = await resolveParams(context);

    const { data: note } = await supabase
      .from('org_research_notes')
      .select('id, author_id, status')
      .eq('id', id)
      .eq('org_id', member.org_id)
      .maybeSingle();
    if (!note) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    /* Approved work: an author or manager archives it. A draft: its author or an executive. */
    const isAuthor = note.author_id === member.user_id;
    const approved = ['published', 'superseded', 'archived'].includes(note.status);
    if (!isAuthor && !assertOrgRole(member, approved ? MANAGER_ROLES : ['executive'])) {
      return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
    }

    // Published/superseded docs are institutional memory, archive, never delete.
    if (approved) {
      const { error } = await supabase
        .from('org_research_notes')
        .update({ status: 'archived', updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, archived: true });
    }

    const { error } = await supabase.from('org_research_notes').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  },
  { requireAuth: true },
);
