import { professionalRoute } from '@/lib/professional/route';
import { chooseCard, myCard, stepCard } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Your Ezana Card. POST { step: 'on' | 'replace' | 'off' }. PUT: what it shows. */
export const GET = professionalRoute(({ user }) => myCard(user.id));
export const POST = professionalRoute(({ user, body }) => stepCard(user.id, body.step), {
  strict: true,
});
export const PUT = professionalRoute(({ user, body }) => chooseCard(user.id, body));
