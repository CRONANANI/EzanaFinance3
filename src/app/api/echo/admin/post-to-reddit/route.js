import { NextResponse } from 'next/server';
import { runRedditPosterAgent } from '@/lib/agents/reddit-poster-agent';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/echo/admin/post-to-reddit
 *
 * Body: { articleId: string, dryRun?: boolean }
 *
 *
 * Triggers the Reddit posting agent for ONE article. Idempotent — re-running
 * for the same article skips subreddits already posted to.
 */
export const POST = withAdmin('echo.reddit', async (request, { audit }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const articleId = typeof body?.articleId === 'string' ? body.articleId.trim() : '';
  if (!articleId) {
    return NextResponse.json({ error: 'articleId is required' }, { status: 400 });
  }

  const dryRun = body?.dryRun === true;
  audit.target(articleId, { dry_run: dryRun });

  const started = Date.now();
  try {
    const summary = await runRedditPosterAgent({ articleId, dryRun });
    return NextResponse.json({
      ok: true,
      dryRun,
      elapsedMs: Date.now() - started,
      ...summary,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err?.message || 'Agent run failed',
        elapsedMs: Date.now() - started,
      },
      { status: 500 },
    );
  }
});

/**
 * GET — bearer-token alternative for triggering from curl/scripts without
 * a Supabase session. Uses CRON_SECRET so you can fire from a terminal.
 *
 * Example:
 *   curl -X GET -H "Authorization: Bearer $CRON_SECRET" \
 *     "https://ezana.world/api/echo/admin/post-to-reddit?articleId=nvidia-worlds-second-most-valuable-asset-2026"
 */
export const GET = withAdmin('echo.reddit.run', async (request, { audit }) => {
  const url = new URL(request.url);
  const articleId = url.searchParams.get('articleId')?.trim();
  const dryRun = url.searchParams.get('dryRun') === 'true';
  audit.target(articleId, { dry_run: dryRun });

  if (!articleId) {
    return NextResponse.json({ error: 'articleId query param required' }, { status: 400 });
  }

  const started = Date.now();
  try {
    const summary = await runRedditPosterAgent({ articleId, dryRun });
    return NextResponse.json({
      ok: true,
      dryRun,
      elapsedMs: Date.now() - started,
      ...summary,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message, elapsedMs: Date.now() - started },
      { status: 500 },
    );
  }
});
