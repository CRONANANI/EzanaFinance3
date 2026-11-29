import { withApiGuard } from '@/lib/api-guard';
import {
  linkDeliverable,
  reorderDeliverables,
  uploadDeliverableFile,
} from '@/lib/org-dossiers-server';
import { dossierContext, readJson, respond } from '../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* POST /api/org/dossiers/[id]/deliverables
   multipart/form-data { file, title, deliverable_type, description, visibility, requirement_key }
     uploads a file (type and size checked on the server) into the private bucket;
   application/json { source_kind: research_note | sonar_report, ref_id, title, deliverable_type }
     references an existing document the member can read (no copy). */
export const POST = withApiGuard(
  async (request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id } = await context.params;
    const ct = request.headers.get('content-type') || '';
    if (ct.includes('multipart/form-data')) {
      let form;
      try {
        form = await request.formData();
      } catch {
        return respond({ error: 'Expected multipart/form-data.', status: 400 });
      }
      return respond(await uploadDeliverableFile(c.supabase, c.admin, c.member, id, form), 201);
    }
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await linkDeliverable(c.supabase, c.admin, c.member, id, body), 201);
  },
  { requireAuth: true },
);

/* PATCH { order: [deliverableId, ...] } saves the manifest order. */
export const PATCH = withApiGuard(
  async (request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id } = await context.params;
    const body = await readJson(request);
    if (!body || !Array.isArray(body.order))
      return respond({ error: 'Send an order list.', status: 400 });
    return respond(await reorderDeliverables(c.supabase, c.admin, c.member, id, body.order));
  },
  { requireAuth: true },
);
