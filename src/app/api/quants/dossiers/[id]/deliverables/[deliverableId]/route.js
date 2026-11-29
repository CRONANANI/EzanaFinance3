import { withApiGuard } from '@/lib/api-guard';
import {
  listDeliverableVersions,
  openDeliverable,
  removeDeliverable,
  updateDeliverable,
  uploadDeliverableFile,
} from '@/lib/org-dossiers-server';
import { quantDossierContext, readJson, respond } from '../../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = withApiGuard(
  async (request, user, context) => {
    const { id, deliverableId } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    const sp = new URL(request.url).searchParams;
    if (sp.get('versions') === '1')
      return respond(
        await listDeliverableVersions(c.supabase, c.admin, c.principal, id, deliverableId),
      );
    const v = Number(sp.get('version'));
    return respond(
      await openDeliverable(c.supabase, c.admin, c.principal, id, deliverableId, {
        version: Number.isInteger(v) && v > 0 ? v : null,
      }),
    );
  },
  { requireAuth: true },
);

export const POST = withApiGuard(
  async (request, user, context) => {
    const { id, deliverableId } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    let form;
    try {
      form = await request.formData();
    } catch {
      return respond({ error: 'Expected multipart/form-data.', status: 400 });
    }
    return respond(
      await uploadDeliverableFile(c.supabase, c.admin, c.principal, id, form, { deliverableId }),
      201,
    );
  },
  { requireAuth: true },
);

export const PATCH = withApiGuard(
  async (request, user, context) => {
    const { id, deliverableId } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(
      await updateDeliverable(c.supabase, c.admin, c.principal, id, deliverableId, body),
    );
  },
  { requireAuth: true },
);

export const DELETE = withApiGuard(
  async (_request, user, context) => {
    const { id, deliverableId } = await context.params;
    const c = await quantDossierContext(user, id);
    if (c.response) return c.response;
    return respond(await removeDeliverable(c.supabase, c.admin, c.principal, id, deliverableId));
  },
  { requireAuth: true },
);
