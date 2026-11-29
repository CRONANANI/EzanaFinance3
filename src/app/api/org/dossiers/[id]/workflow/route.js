import { withApiGuard } from '@/lib/api-guard';
import { runWorkflow } from '@/lib/org-dossiers-server';
import { dossierContext, readJson, respond } from '../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* POST /api/org/dossiers/[id]/workflow
   { action: submit | start_review | request_revisions | approve | comment | archive | reopen, note }
   Approval freezes the current revision; a later material change opens a new
   revision that does not inherit it. The linked pitch's stage is untouched. */
export const POST = withApiGuard(
  async (request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id } = await context.params;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await runWorkflow(c.supabase, c.admin, c.member, id, body));
  },
  { requireAuth: true },
);
