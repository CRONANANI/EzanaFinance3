import { professionalRoute } from '@/lib/professional/route';
import { companyOf, saveCompany, stepMember } from '@/lib/professional/network';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = professionalRoute(({ user, params }) => companyOf(user.id, params.id));
export const PUT = professionalRoute(({ user, params, body }) =>
  saveCompany(user.id, params.id, body),
);
/** { step: 'invite' | 'accept' | 'decline' | 'remove', username, role } */
export const POST = professionalRoute(
  ({ user, params, body }) => stepMember(user.id, params.id, body),
  {
    strict: true,
  },
);
