import { professionalRoute } from '@/lib/professional/route';
import { askRecommendation } from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = professionalRoute(({ user, body }) => askRecommendation(user.id, body), {
  strict: true,
});
