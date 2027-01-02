import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { Refused } from '@/lib/professional/server';
import { openDemo } from '@/lib/councils/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const answer = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

/** { key }: what a demonstration pass opens. The data itself is invented and in the page. */
export const POST = withApiGuard(
  async (request) => {
    const body = await request.json().catch(() => ({}));
    try {
      const scenes = await openDemo(body.key);
      return scenes ? answer({ scenes }) : answer({ error: 'This demonstration has ended.' }, 404);
    } catch (e) {
      if (e instanceof Refused) return answer({ error: e.message }, e.status);
      console.error('councils', e?.message);
      return answer({ error: 'That did not work. Please try again.' }, 500);
    }
  },
  { requireAuth: false, strict: true },
);
