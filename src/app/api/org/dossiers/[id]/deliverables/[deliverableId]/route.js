import { withApiGuard } from '@/lib/api-guard';
import {
  listDeliverableVersions,
  openDeliverable,
  removeDeliverable,
  updateDeliverable,
  uploadDeliverableFile,
} from '@/lib/org-dossiers-server';
import { dossierContext, readJson, respond } from '../../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* GET ?versions=1 lists file versions; otherwise opens the deliverable
   (?version=N for a historic file): a five-minute signed URL for a file the
   member may read, or the internal link for a note or Sonar report. */
export const GET = withApiGuard(
  async (request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id, deliverableId } = await context.params;
    const sp = new URL(request.url).searchParams;
    if (sp.get('versions') === '1')
      return respond(
        await listDeliverableVersions(c.supabase, c.admin, c.member, id, deliverableId),
      );
    const v = Number(sp.get('version'));
    return respond(
      await openDeliverable(c.supabase, c.admin, c.member, id, deliverableId, {
        version: Number.isInteger(v) && v > 0 ? v : null,
      }),
    );
  },
  { requireAuth: true },
);

/* POST multipart { file }: a new version of a file deliverable (the old
   version is kept, the review state resets). */
export const POST = withApiGuard(
  async (request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id, deliverableId } = await context.params;
    let form;
    try {
      form = await request.formData();
    } catch {
      return respond({ error: 'Expected multipart/form-data.', status: 400 });
    }
    return respond(
      await uploadDeliverableFile(c.supabase, c.admin, c.member, id, form, { deliverableId }),
      201,
    );
  },
  { requireAuth: true },
);

/* PATCH { title, deliverable_type, description, visibility, requirement_key,
   completion_status, review_status, note } */
export const PATCH = withApiGuard(
  async (request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id, deliverableId } = await context.params;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await updateDeliverable(c.supabase, c.admin, c.member, id, deliverableId, body));
  },
  { requireAuth: true },
);

/* DELETE removes it from the manifest; its history and stored files stay. */
export const DELETE = withApiGuard(
  async (_request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id, deliverableId } = await context.params;
    return respond(await removeDeliverable(c.supabase, c.admin, c.member, id, deliverableId));
  },
  { requireAuth: true },
);
