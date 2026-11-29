import { withApiGuard } from '@/lib/api-guard';
import { shareToOrganization } from '@/lib/org-dossiers-server';
import { quantDossierContext, respond } from '../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* POST: explicitly share a PERSONAL dossier with the caller's active org as
   a draft copy. The personal original stays private and unchanged. */
export const POST = withApiGuard(
  async (_request, user, context) => {
    const { id } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    if (!c.principal.personal)
      return respond({ error: 'Only a personal dossier is shared this way.', status: 409 });
    return respond(await shareToOrganization(c.supabase, c.admin, user, c.member, id), 201);
  },
  { requireAuth: true },
);
