import { professionalRoute } from '@/lib/professional/route';
import { searchPeople, viewPerson } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** POST { ref }: one person. POST { search }: a question. Each is counted before it is answered. */
export const POST = professionalRoute(({ user, params, body }) =>
  body.ref
    ? viewPerson(user.id, params.id, body.ref)
    : searchPeople(
        user.id,
        params.id,
        body.search && typeof body.search === 'object' ? body.search : {},
      ),
);
