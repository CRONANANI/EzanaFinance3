import { professionalRoute } from '@/lib/professional/route';
import { endLink, makeLink } from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** A private link that ends. Its address is in this answer and nowhere else. */
export const POST = professionalRoute(({ user, body }) => makeLink(user.id, body), {
  strict: true,
});
export const DELETE = professionalRoute(({ user, body }) => endLink(user.id, body.id));
