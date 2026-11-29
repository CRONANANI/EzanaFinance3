import { withApiGuard } from '@/lib/api-guard';
import { getRequirements, setRequirements } from '@/lib/org-dossiers-server';
import { dossierContext, readJson, respond } from '../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* GET: the checklist per dossier type (org override or the default). */
export const GET = withApiGuard(
  async (_request, user) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    return respond(await getRequirements(c.supabase, c.member));
  },
  { requireAuth: true },
);

/* PUT { dossier_type, items: [{ key, label, deliverable_type, required }] }
   Executives, or portfolio managers with the approval right. */
export const PUT = withApiGuard(
  async (request, user) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    return respond(await setRequirements(c.supabase, c.admin, c.member, body));
  },
  { requireAuth: true },
);
