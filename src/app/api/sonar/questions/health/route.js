import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { requireUser } from '@/lib/supabase';
import { readQuestionEvents } from '@/lib/sonar/companion/question-events';
import { questionHealth } from '@/lib/sonar/companion/question-usefulness';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/sonar/questions/health: which suggested questions are switched off and how useful
 * the measured ones were, over all readers. Ids and one number each; nothing about a reader.
 * Counted at most once an hour. If the counts cannot be read, nothing is switched off.
 */
const load = unstable_cache(
  async () => questionHealth(await readQuestionEvents()),
  ['sonar-question-health-v1'],
  {
    revalidate: 3600,
  },
);

export async function GET(request) {
  try {
    await requireUser(request);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const health = await load().catch((e) => {
    console.warn('[sonar/questions/health]', e?.message);
    return { disabled: [], usefulness: {} };
  });
  return NextResponse.json(health, { headers: { 'Cache-Control': 'private, max-age=3600' } });
}
