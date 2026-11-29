import { withApiGuard } from '@/lib/api-guard';
import { loadPickers } from '@/lib/org-dossiers-server';
import { dossierContext, respond } from '../_ctx';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* GET: desks, members, pitches, meetings, notes, Sonar reports and
   assignments the member can read, for the create and link dialogs. */
export const GET = withApiGuard(
  async (_request, user) => {
    const c = await dossierContext(user);
    if (c.response) return c.response;
    return respond(await loadPickers(c.supabase, c.member));
  },
  { requireAuth: true },
);
