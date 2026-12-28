/**
 * /api/echo/articles
 * GET — list published articles (public) or author's own articles (auth'd)
 * POST — create/save draft or submit for review (auth'd partner with writer approval)
 * PATCH — update article (auth'd approved writer, own articles only; a title/body
 *   change on a published article sends it back to 'submitted' for review)
 */
import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getCurrentUser, getLazyAdminClient } from '@/lib/supabase';
import { revalidateTag } from 'next/cache';
import { ECHO_HUB_TAG } from '@/lib/echo/hub-cache';
import { logger } from '@/lib/logger';

import { removeEmDashes } from '@/lib/text/em-dash';
export const dynamic = 'force-dynamic';

const admin = getLazyAdminClient();

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export const GET = withApiGuard(
  async (request, user) => {
    const { searchParams } = new URL(request.url);
    const authorId = searchParams.get('authorId');
    const category = searchParams.get('category');
    const search = searchParams.get('search');
    const myArticles = searchParams.get('my') === 'true';
    const slug = searchParams.get('slug');

    if (slug) {
      const { data: article } = await admin
        .from('echo_articles')
        .select('*')
        .eq('article_slug', slug)
        .eq('article_status', 'published')
        .single();

      if (!article) return NextResponse.json({ error: 'Article not found' }, { status: 404 });

      await admin
        .from('echo_articles')
        .update({ view_count: (article.view_count || 0) + 1 })
        .eq('id', article.id);

      return NextResponse.json({ article });
    }

    if (myArticles) {
      const { data: articles } = await admin
        .from('echo_articles')
        .select('*')
        .eq('author_id', user.id)
        .order('created_at', { ascending: false });

      return NextResponse.json({ articles: articles || [] });
    }

    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = 20;
    const start = (page - 1) * pageSize;

    let query = admin
      .from('echo_articles')
      .select(
        'id, author_id, author_name, author_avatar, article_title, article_slug, article_excerpt, article_category, cover_image_url, read_time_minutes, view_count, like_count, published_at',
        { count: 'exact' },
      )
      .eq('article_status', 'published')
      .order('published_at', { ascending: false })
      .range(start, start + pageSize - 1);

    if (authorId) query = query.eq('author_id', authorId);
    if (category) query = query.eq('article_category', category);
    if (search) {
      const safe = search
        .replace(/[(){}[\];,`'"\\%_]/g, '')
        .slice(0, 100)
        .trim();
      if (safe) {
        query = query.or(`article_title.ilike.%${safe}%,author_name.ilike.%${safe}%`);
      }
    }

    const { data: articles, count } = await query;
    return NextResponse.json({ articles: articles || [], total: count ?? 0 });
  },
  { requireAuth: true },
);

export const POST = withApiGuard(
  async (request, user) => {
    const { data: partner } = await admin
      .from('partners')
      .select('echo_writer_approved, display_name, avatar_url')
      .eq('user_id', user.id)
      .single();

    if (!partner?.echo_writer_approved) {
      return NextResponse.json(
        {
          error:
            'You must be an approved Echo writer to submit articles. Apply via Creator Studio.',
        },
        { status: 403 },
      );
    }

    const body = await request.json();
    const { title, excerpt, body: articleBody, category, coverImageUrl, action } = body;
    const seriesId = typeof body.seriesId === 'string' && body.seriesId ? body.seriesId : null;
    const seriesOrder = Number.isInteger(body.seriesOrder) ? body.seriesOrder : null;

    if (!title || !articleBody) {
      return NextResponse.json({ error: 'Title and body are required' }, { status: 400 });
    }

    const slug = slugify(title) + '-' + Date.now().toString(36);
    const status = action === 'submit' ? 'submitted' : 'draft';
    const wordCount = articleBody.trim().split(/\s+/).filter(Boolean).length;
    const readTime = Math.max(1, Math.round(wordCount / 200));

    const { data: article, error: insertErr } = await admin
      .from('echo_articles')
      .insert({
        author_id: user.id,
        author_name: partner.display_name || user.email?.split('@')[0] || 'Anonymous',
        author_avatar: partner.avatar_url || null,
        /* House style: no em dashes in published text (src/lib/text/em-dash.js). */
        article_title: removeEmDashes(title),
        article_slug: slug,
        article_excerpt: removeEmDashes(excerpt || articleBody.slice(0, 200) + '...'),
        article_body: removeEmDashes(articleBody),
        article_category: category || 'Markets',
        cover_image_url: coverImageUrl || null,
        article_status: status,
        read_time_minutes: readTime,
        series_id: seriesId,
        series_order: seriesOrder,
        submitted_at: action === 'submit' ? new Date().toISOString() : null,
      })
      .select()
      .single();

    if (insertErr) {
      console.error('[Echo] Article insert error:', insertErr);
      return NextResponse.json({ error: 'Failed to save article' }, { status: 500 });
    }

    revalidateTag(ECHO_HUB_TAG, { expire: 0 });
    return NextResponse.json({ success: true, article });
  },
  { requireAuth: true },
);

export const PATCH = withApiGuard(
  async (request, user) => {
    const body = await request.json();
    const { articleId, title, excerpt, body: articleBody, category, coverImageUrl, action } = body;

    if (!articleId) return NextResponse.json({ error: 'articleId required' }, { status: 400 });

    // QA PAR-11: editing needs the same writer approval as submitting.
    const { data: partner } = await admin
      .from('partners')
      .select('echo_writer_approved')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!partner?.echo_writer_approved) {
      return NextResponse.json(
        { error: 'You must be an approved Echo writer to edit articles.' },
        { status: 403 },
      );
    }

    const { data: current, error: loadErr } = await admin
      .from('echo_articles')
      .select('id, article_status, article_title, article_body')
      .eq('id', articleId)
      .eq('author_id', user.id)
      .maybeSingle();
    if (loadErr) return NextResponse.json({ error: 'Update failed' }, { status: 500 });
    if (!current) return NextResponse.json({ error: 'Article not found' }, { status: 404 });

    const updates = { updated_at: new Date().toISOString() };
    if (title) updates.article_title = title;
    if (excerpt) updates.article_excerpt = excerpt;
    if (articleBody) {
      updates.article_body = articleBody;
      const wordCount = articleBody.trim().split(/\s+/).filter(Boolean).length;
      updates.read_time_minutes = Math.max(1, Math.round(wordCount / 200));
    }
    if (category) updates.article_category = category;
    if (coverImageUrl !== undefined) updates.cover_image_url = coverImageUrl;
    if (body.seriesId !== undefined) updates.series_id = body.seriesId || null;
    if (body.seriesOrder !== undefined) {
      updates.series_order = Number.isInteger(body.seriesOrder) ? body.seriesOrder : null;
    }

    /* House style: no em dashes in published text (src/lib/text/em-dash.js). */
    for (const k of ['article_title', 'article_excerpt', 'article_body']) {
      if (typeof updates[k] === 'string') updates[k] = removeEmDashes(updates[k]);
    }

    // QA PAR-11: a published article whose title or body changes goes back
    // through review instead of changing live.
    const contentChanged =
      (updates.article_title !== undefined && updates.article_title !== current.article_title) ||
      (updates.article_body !== undefined && updates.article_body !== current.article_body);
    const reReview = current.article_status === 'published' && contentChanged;

    if (action === 'submit' || reReview) {
      updates.article_status = 'submitted';
      updates.submitted_at = new Date().toISOString();
    }

    const { data: article, error: updateErr } = await admin
      .from('echo_articles')
      .update(updates)
      .eq('id', articleId)
      .eq('author_id', user.id)
      .select()
      .single();

    if (updateErr) return NextResponse.json({ error: 'Update failed' }, { status: 500 });

    if (reReview) {
      // No editor-notification channel exists yet (no editor role or review
      // queue in the app). Until one does, the re-review is logged so the
      // editors can find it in the logs and in article_status = 'submitted'.
      logger.warn('Echo article edited after publish: back to review', {
        articleId,
        authorId: user.id,
        title: article?.article_title,
      });
    }

    revalidateTag(ECHO_HUB_TAG, { expire: 0 });
    return NextResponse.json({ success: true, article, resubmittedForReview: reReview });
  },
  { requireAuth: true },
);
