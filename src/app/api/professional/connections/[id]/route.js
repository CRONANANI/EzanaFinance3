import { professionalRoute } from '@/lib/professional/route';
import { stepConnection } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** { step }: accept, decline, withdraw, remove, block, or message (between two who are connected). */
export const POST = professionalRoute(({ user, body, params }) =>
  stepConnection(user.id, params.id, String(body.step)),
);
