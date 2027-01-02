import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getCurrentUser } from '@/lib/supabase';
import { Refused, previewPage, readPage } from '@/lib/professional/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PRIVATE = { 'Cache-Control': 'private, no-store' };
const answer = (body, status = 200) => NextResponse.json(body, { status, headers: PRIVATE });

/**
 * POST { handle, token }: a page opened with a private link. The token comes in the body, so it is
 * in no address, log or referrer. POST { preview }: your own page as an audience would see it.
 */
export const POST = withApiGuard(
  async (request) => {
    const body = await request.json().catch(() => ({}));
    const user = await getCurrentUser(request);
    try {
      if (body?.preview) {
        if (!user) return answer({ error: 'Unauthorized' }, 401);
        return answer({ page: await previewPage(user.id, body.preview) });
      }
      const page = await readPage({
        handle: body?.handle,
        token: body?.token,
        viewerId: user?.id || null,
      });
      return page ? answer({ page }) : answer({ error: 'This page is not open.' }, 404);
    } catch (e) {
      if (e instanceof Refused) return answer({ error: e.message }, e.status);
      console.error('professional view', e?.message);
      return answer({ error: 'That did not work. Please try again.' }, 500);
    }
  },
  { requireAuth: false, strict: true },
);
