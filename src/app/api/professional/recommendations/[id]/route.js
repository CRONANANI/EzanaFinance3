import { professionalRoute } from '@/lib/professional/route';
import { stepRecommendation } from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** { step }: the author writes, declines or withdraws; the person it is about shows, hides or cancels. */
export const POST = professionalRoute(({ user, body, params }) =>
  stepRecommendation(user.id, params.id, body.step, body.body),
);
