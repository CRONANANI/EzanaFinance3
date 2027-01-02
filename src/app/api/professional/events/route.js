import { professionalRoute } from '@/lib/professional/route';
import { chooseEvent, myEvents } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** The games you play in, and whether the employers let into each may see you there. */
export const GET = professionalRoute(async ({ user, request }) => ({
  events: await myEvents(user.id, new URL(request.url).searchParams.get('game')),
}));
export const POST = professionalRoute(({ user, body }) => chooseEvent(user.id, body.id, body.on), {
  strict: true,
});
