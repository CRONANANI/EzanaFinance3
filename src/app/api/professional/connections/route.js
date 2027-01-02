import { professionalRoute } from '@/lib/professional/route';
import { connect, connectionsOf } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = professionalRoute(async ({ user }) => ({
  connections: await connectionsOf(user.id),
}));
/** { card | page, note, employer }: ask one person. They answer. */
export const POST = professionalRoute(({ user, body }) => connect(user.id, body), { strict: true });
