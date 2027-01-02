import { professionalRoute } from '@/lib/professional/route';
import { dropPerson, savePerson, savedPeople } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = professionalRoute(async ({ user, params }) => ({
  people: await savedPeople(user.id, params.id),
}));
export const POST = professionalRoute(({ user, params, body }) =>
  savePerson(user.id, params.id, body),
);
export const DELETE = professionalRoute(({ user, params, body }) =>
  dropPerson(user.id, params.id, body.ref),
);
