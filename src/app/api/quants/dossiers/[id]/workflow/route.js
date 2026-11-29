import { withApiGuard } from '@/lib/api-guard';
import { runWorkflow } from '@/lib/org-dossiers-server';
import { quantDossierContext, readJson, respond } from '../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = withApiGuard(
  async (request, user, context) => {
    const { id } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await runWorkflow(c.supabase, c.admin, c.principal, id, body));
  },
  { requireAuth: true },
);
