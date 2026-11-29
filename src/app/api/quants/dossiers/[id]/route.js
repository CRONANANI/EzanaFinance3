import { withApiGuard } from '@/lib/api-guard';
import { loadDossierDetail, runWorkflow, updateDossier } from '@/lib/org-dossiers-server';
import { quantDossierContext, readJson, respond } from '../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = withApiGuard(
  async (_request, user, context) => {
    const { id } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    return respond(await loadDossierDetail(c.supabase, c.admin, c.principal, id));
  },
  { requireAuth: true },
);

export const PATCH = withApiGuard(
  async (request, user, context) => {
    const { id } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await updateDossier(c.supabase, c.admin, c.principal, id, body));
  },
  { requireAuth: true },
);

export const DELETE = withApiGuard(
  async (_request, user, context) => {
    const { id } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    return respond(await runWorkflow(c.supabase, c.admin, c.principal, id, { action: 'archive' }));
  },
  { requireAuth: true },
);
