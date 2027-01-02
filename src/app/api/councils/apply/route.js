import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { Refused } from '@/lib/professional/server';
import { applyTo, followApplication } from '@/lib/councils/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const answer = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

/**
 * Anyone may send an application, with no account. { slug, … }: send one. { key }: how it stands.
 * The key comes in the body, so it is in no address or log.
 */
export const POST = withApiGuard(
  async (request) => {
    const body = await request.json().catch(() => ({}));
    try {
      return answer(
        body.key ? await followApplication(body.key) : await applyTo(String(body.slug || ''), body),
      );
    } catch (e) {
      if (e instanceof Refused) return answer({ error: e.message }, e.status);
      console.error('councils', e?.message);
      return answer({ error: 'That did not work. Please try again.' }, 500);
    }
  },
  { requireAuth: false, strict: true },
);
