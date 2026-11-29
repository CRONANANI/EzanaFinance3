import { withApiGuard } from '@/lib/api-guard';
import {
  linkDeliverable,
  reorderDeliverables,
  uploadDeliverableFile,
} from '@/lib/org-dossiers-server';
import { quantDossierContext, readJson, respond } from '../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* POST multipart { file, ... } uploads; JSON { source_kind: backtest_run |
   validation_run | strategy_version, ref_id } links one of the caller's own
   finished Quant Lab results and freezes its recorded facts. */
export const POST = withApiGuard(
  async (request, user, context) => {
    const { id } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    const ct = request.headers.get('content-type') || '';
    if (ct.includes('multipart/form-data')) {
      let form;
      try {
        form = await request.formData();
      } catch {
        return respond({ error: 'Expected multipart/form-data.', status: 400 });
      }
      return respond(await uploadDeliverableFile(c.supabase, c.admin, c.principal, id, form), 201);
    }
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await linkDeliverable(c.supabase, c.admin, c.principal, id, body), 201);
  },
  { requireAuth: true },
);

export const PATCH = withApiGuard(
  async (request, user, context) => {
    const { id } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    const body = await readJson(request);
    if (!body || !Array.isArray(body.order))
      return respond({ error: 'Send an order list.', status: 400 });
    return respond(await reorderDeliverables(c.supabase, c.admin, c.principal, id, body.order));
  },
  { requireAuth: true },
);
