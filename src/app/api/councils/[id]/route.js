import { professionalRoute } from '@/lib/professional/route';
import { councilDesk, saveListing, stepCouncil } from '@/lib/councils/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** GET /api/councils/<address>: for whoever keeps the page. PUT and POST name the listing by id. */
export const GET = professionalRoute(({ user, params }) => councilDesk(user.id, params.id));
export const PUT = professionalRoute(({ user, params, body }) =>
  saveListing(user.id, params.id, body),
);
/** { step: 'name_me' | 'claim' | 'withdraw' } */
export const POST = professionalRoute(
  ({ user, params, body }) => stepCouncil(user.id, params.id, body),
  {
    strict: true,
  },
);
