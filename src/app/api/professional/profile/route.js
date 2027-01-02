import { professionalRoute } from '@/lib/professional/route';
import {
  chooseCredentials,
  isReady,
  readDesk,
  saveProfile,
  startProfile,
} from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Your own professional profile, with everything the editor shows. `?status`: only whether it is open. */
export const GET = professionalRoute(({ user, request }) =>
  new URL(request.url).searchParams.has('status') ? isReady() : readDesk(user.id),
);
/** Start one. Nothing about it is visible to anyone else. */
export const POST = professionalRoute(({ user }) => startProfile(user.id), { strict: true });
export const PUT = professionalRoute(({ user, body }) =>
  Array.isArray(body.shown_credentials)
    ? chooseCredentials(user.id, body.shown_credentials)
    : saveProfile(user.id, body),
);
