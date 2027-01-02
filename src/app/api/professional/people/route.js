import { professionalRoute } from '@/lib/professional/route';
import { namePerson, unnamePeople } from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Name someone on a draft. They are shown nowhere until they agree. */
export const POST = professionalRoute(({ user, body }) => namePerson(user.id, body.work, body), {
  strict: true,
});
export const DELETE = professionalRoute(({ user, body }) => unnamePeople(user.id, body.work));
