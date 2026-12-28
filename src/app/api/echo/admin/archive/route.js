import { NextResponse } from 'next/server';
import { archiveArticle, republishArticle } from '@/lib/echo-article-status';
import { getArticleBySlug } from '@/lib/echo-data';
import { revalidateTag } from 'next/cache';
import { ECHO_HUB_TAG } from '@/lib/echo/hub-cache';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';

/**
 * POST /api/echo/admin/archive
 * Body: { articleId: string, notes?: string }
 * Admin-only. Archives the article.
 */
export const POST = withAdmin('echo.archive', async (request, { user, audit }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const articleId = typeof body?.articleId === 'string' ? body.articleId.trim() : '';
  audit.target(articleId);
  if (!articleId) return NextResponse.json({ error: 'articleId required' }, { status: 400 });

  const article = await getArticleBySlug(articleId);
  if (!article) return NextResponse.json({ error: 'Article not found' }, { status: 404 });

  const notes = typeof body?.notes === 'string' ? body.notes.slice(0, 500) : null;

  try {
    const result = await archiveArticle({
      articleId,
      userId: user.id,
      userEmail: user.email,
      notes,
    });
    revalidateTag(ECHO_HUB_TAG, { expire: 0 });
    return NextResponse.json({ ok: true, status: result });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
});

/**
 * DELETE /api/echo/admin/archive
 * Body: { articleId: string }
 * Admin-only. Republishes (un-archives) the article.
 */
export const DELETE = withAdmin('echo.restore', async (request, { user, audit }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const articleId = typeof body?.articleId === 'string' ? body.articleId.trim() : '';
  audit.target(articleId);
  if (!articleId) return NextResponse.json({ error: 'articleId required' }, { status: 400 });

  try {
    const result = await republishArticle({
      articleId,
      userId: user.id,
      userEmail: user.email,
    });
    revalidateTag(ECHO_HUB_TAG, { expire: 0 });
    return NextResponse.json({ ok: true, status: result });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
});
