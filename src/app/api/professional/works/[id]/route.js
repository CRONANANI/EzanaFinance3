import { professionalRoute } from '@/lib/professional/route';
import { correctWork, dropDraft, saveWork, stepWork } from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const PUT = professionalRoute(({ user, body, params }) =>
  saveWork(user.id, params.id, body),
);
/** { step }: request, recall, accept, decline, council_approve, council_return, withdraw, correct. */
export const POST = professionalRoute(
  ({ user, body, params }) =>
    body.step === 'correct'
      ? correctWork(user.id, params.id)
      : stepWork(user.id, params.id, body.step, body.reason),
  { strict: true },
);
export const DELETE = professionalRoute(({ user, params }) => dropDraft(user.id, params.id));
