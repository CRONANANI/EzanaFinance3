import { withApiGuard } from '@/lib/api-guard';
import { setFollow } from '@/lib/org-dossiers-server';
import { dossierContext, readJson, respond } from '../../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* POST /api/org/dossiers/[id]/follow { followed: boolean } */
export const POST = withApiGuard(
  async (request, user, context) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    const { id } = await context.params;
    const body = (await readJson(request)) || {};
    return respond(await setFollow(c.supabase, c.admin, c.member, id, body.followed));
  },
  { requireAuth: true },
);
