import { withApiGuard } from '@/lib/api-guard';
import { loadQuantPickers } from '@/lib/org-dossiers-server';
import { quantContext, respond } from '../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* GET: the caller's own strategies, versions and finished runs (RLS by owner). */
export const GET = withApiGuard(
  async (_request, user) => {
    const c = await quantContext(user);
    if (c.response) return c.response;
    return respond(await loadQuantPickers(c.supabase, user));
  },
  { requireAuth: true },
);
