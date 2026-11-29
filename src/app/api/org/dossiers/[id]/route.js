import { withApiGuard } from '@/lib/api-guard';
import { loadDossierDetail, runWorkflow, updateDossier } from '@/lib/org-dossiers-server';
import { dossierContext, readJson, respond } from '../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* GET /api/org/dossiers/[id]: the dossier, its visible manifest, the count of
   restricted deliverables, members, review history, frozen revisions,
   requirements, linked pitch, meeting and assignments, and the viewer's
   capabilities. Records the visit (for "updated since your last visit"). */
export const GET = withApiGuard(
  async (_request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id } = await context.params;
    return respond(await loadDossierDetail(c.supabase, c.admin, c.member, id));
  },
  { requireAuth: true },
);

/* PATCH: metadata, seats, visibility, links. Status moves through /workflow. */
export const PATCH = withApiGuard(
  async (request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id } = await context.params;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await updateDossier(c.supabase, c.admin, c.member, id, body));
  },
  { requireAuth: true },
);

/* DELETE archives (soft). Nothing is hard-deleted from a dossier's history. */
export const DELETE = withApiGuard(
  async (_request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id } = await context.params;
    return respond(await runWorkflow(c.supabase, c.admin, c.member, id, { action: 'archive' }));
  },
  { requireAuth: true },
);
