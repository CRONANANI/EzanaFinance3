import { professionalRoute } from '@/lib/professional/route';
import { addWork } from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = professionalRoute(({ user, body }) => addWork(user.id, body), { strict: true });
