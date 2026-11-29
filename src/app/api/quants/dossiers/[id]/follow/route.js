import { withApiGuard } from '@/lib/api-guard';
import { setFollow } from '@/lib/org-dossiers-server';
import { quantDossierContext, readJson, respond } from '../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = withApiGuard(
  async (request, user, context) => {
    const { id } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    const body = (await readJson(request)) || {};
    return respond(await setFollow(c.supabase, c.admin, c.principal, id, body.followed));
  },
  { requireAuth: true },
);
