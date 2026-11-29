import { withApiGuard } from '@/lib/api-guard';
import { createDossier, listQuantDossiers, personalPrincipal } from '@/lib/org-dossiers-server';
import { quantContext, readJson, respond } from './_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/*
 * GET /api/quants/dossiers?view=&q=&category=&asset=&status=&scope=personal|org&strategy=
 * The caller's personal quant dossiers and, with an active membership, the
 * org quant dossiers they may read. Read checks run before ranking.
 *
 * POST { scope: 'personal' | 'org', title, quant_category, strategy_id, ... }
 * Personal is the default and is always private. 'org' needs an active
 * membership and is governed by that org's permissions.
 */
export const GET = withApiGuard(
  async (request, user) => {
    const c = await quantContext(user);
    if (c.response) return c.response;
    const sp = new URL(request.url).searchParams;
    return respond(
      await listQuantDossiers(c.supabase, c.admin, user, c.member, sp, {
        sampleViewer: c.sampleViewer,
      }),
    );
  },
  { requireAuth: true },
);

export const POST = withApiGuard(
  async (request, user) => {
    const c = await quantContext(user);
    if (c.response) return c.response;
    const body = await readJson(request);
    if (!body) return respond({ error: 'Expected JSON.', status: 400 });
    const org = body.scope === 'org';
    if (org && !c.member)
      return respond({ error: 'You are not an active member of an organization.', status: 403 });
    const principal = org ? c.member : personalPrincipal(user);
    return respond(
      await createDossier(c.supabase, c.admin, principal, { ...body, workspace: 'quant' }),
      201,
    );
  },
  { requireAuth: true },
);
