import { professionalRoute } from '@/lib/professional/route';
import { employerDesk, requestEmployer } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Your seats at approved employers. POST asks Ezana for an employer account; it opens nothing. */
export const GET = professionalRoute(({ user }) => employerDesk(user.id));
export const POST = professionalRoute(({ user, body }) => requestEmployer(user.id, body), {
  strict: true,
});
