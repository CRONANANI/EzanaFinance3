import { NextResponse } from 'next/server';
import { getArchivedArticleIds } from '@/lib/echo-article-status';
import { getArticleBySlug } from '@/lib/echo-data';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/echo/admin/archived-articles
 * Returns the list of archived articles with their metadata, merged with
 * mock data so the admin UI has everything needed to render them.
 */
export const GET = withAdmin('echo.archived', async () => {
  try {
    const statuses = await getArchivedArticleIds();
    const enriched = await Promise.all(
      statuses.map(async (s) => {
        const article = await getArticleBySlug(s.article_id);
        if (!article) return null;
        return {
          ...article,
          archivedAt: s.archived_at,
          archivedBy: s.archived_by_email,
          notes: s.notes,
        };
      }),
    );
    const articles = enriched.filter(Boolean);

    return NextResponse.json({ articles });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
});
