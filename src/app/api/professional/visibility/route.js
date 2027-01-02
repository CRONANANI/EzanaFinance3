import { professionalRoute } from '@/lib/professional/route';
import { changeAddress, setVisibility } from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** { scope, on }: one choice, and its line of consent. { newAddress: true }: a new page address. */
export const POST = professionalRoute(
  ({ user, body }) =>
    body.newAddress === true ? changeAddress(user.id) : setVisibility(user.id, body.scope, body.on),
  { strict: true },
);
