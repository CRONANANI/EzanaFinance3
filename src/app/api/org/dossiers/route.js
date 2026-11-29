import { withApiGuard } from '@/lib/api-guard';
import { createDossier, listDossiers } from '@/lib/org-dossiers-server';
import { dossierContext, readJson, respond } from './_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/*
 * GET /api/org/dossiers?view=relevant|mine|team|review|recent|approved|all
 *   &q=&type=&status=&sector=&ticker=&team=&visibility=&pitch=&meeting=&assignment=&limit=
 * The dossiers the member may read (row policies), ranked by explainable
 * relevance. Relevance orders; it never widens what is returned.
 *
 * POST /api/org/dossiers  { title, description, dossier_type, sector, tickers,
 *   visibility, team_id, pitch_id, meeting_id, assignment_ids,
 *   responsible_pm_member_id, reviewer_member_id, contributor_member_ids }
 */
export const GET = withApiGuard(
  async (request, user) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { searchParams } = new URL(request.url);
    return respond(await listDossiers(c.supabase, c.admin, c.member, searchParams));
  },
  { requireAuth: true },
);

export const POST = withApiGuard(
  async (request, user) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await createDossier(c.supabase, c.admin, c.member, body), 201);
  },
  { requireAuth: true },
);
