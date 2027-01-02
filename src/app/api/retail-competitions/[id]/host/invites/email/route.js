/**
 * POST { recipients | text, review: true }                     who would be written to (nothing is sent)
 * POST { recipients | text, message?, expiresInDays?, autoApprove?, confirmed: true }   send
 */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { reviewRecipients, sendInvitations } from '@/lib/competitions/retail/service-invites';

export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user, { params }) => {
    const body = await readJson(request);
    const run = body.review === true ? reviewRecipients : sendInvitations;
    return send(await run(getAdminClient(), user, params?.id, body));
  },
  { requireAuth: true, strict: true },
);
