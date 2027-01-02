/**
 * GET  ?page=&status=&q=   one page of participants
 * POST { participantIds, action: approve|reject|remove|disqualify|restore, reason? }
 */
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { readJson, send } from '@/lib/competitions/retail/http';
import { decideParticipant, listParticipants } from '@/lib/competitions/retail/service-host';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (request, user, { params }) => {
    const q = Object.fromEntries(new URL(request.url).searchParams);
    return send(await listParticipants(getAdminClient(), user, params?.id, q));
  },
  { requireAuth: true },
);

export const POST = withApiGuard(
  async (request, user, { params }) =>
    send(await decideParticipant(getAdminClient(), user, params?.id, await readJson(request))),
  { requireAuth: true, strict: true },
);
