/**
 * Live Echo data layer. The reader is served entirely from the database
 * (public.echo_articles). Reads never seed: the curated catalog is written to
 * the database only by POST /api/echo/admin/reseed, which runs after every
 * Echo deploy (mandatory). Seeding on the read path made every cold process
 * upsert ~30 full articles before answering. Rows are mapped to the shape the Echo UI already
 * expects (slug-as-id, author as a string, rich contentBlocks/heroImage).
 *
 * Server-only: depends on the service-role admin client.
 */
import { getAdminClient } from '@/lib/supabase';
import { usDateText, usDatesDeep } from '@/lib/echo-dates';
import { citeVerifyBlocks, hasVerify, stripVerify, stripVerifyDeep } from '@/lib/echo-sources';
import { CURATED_GLOBE_RAILS, devFixtureRows } from '@/lib/echo/curated-seed';
import { CHART_OF_THE_WEEK, buildChartOfTheWeek } from '@/lib/echo/chart-of-the-week';

const admin = getAdminClient();

const CARD_COLS =
  'id, author_id, author_name, author_avatar, article_title, article_slug, article_excerpt, article_category, cover_image_url, hero_image, tags, tickers, article_meta, is_featured, read_time_minutes, view_count, like_count, published_at';

function mapCard(row) {
  return stripVerifyDeep(usDatesDeep({
    id: row.article_slug,
    dbId: row.id,
    slug: row.article_slug,
    title: row.article_title,
    excerpt: row.article_excerpt,
    category: row.article_category || 'markets',
    author: row.author_name,
    authorId: row.author_id || null,
    authorAvatar: row.author_avatar || null,
    featured: !!row.is_featured,
    heroImage: row.hero_image || null,
    // Partner byline chip data ({ name, handle }) — null for staff articles.
    partner: row.article_meta?.partner || null,
    coverImage: row.cover_image_url || null,
    tags: row.tags || [],
    tickers: row.tickers || [],
    meta: row.article_meta || {},
    // Geo taxonomy dims for the homepage globe continent filter.
    geos: Array.isArray(row.article_meta?.geos) ? row.article_meta.geos : [],
    readTime: row.read_time_minutes || 1,
    views: row.view_count || 0,
    likes: row.like_count || 0,
    publishedAt: row.published_at,
  }));
}

/* Nov 18: every text an article carries reads dates month first with an
   ordinal day (lib/echo-dates.js), without rewriting the stored rows. */
function mapFull(row) {
  return {
    ...mapCard(row),
    body: stripVerify(usDateText(row.article_body || '')),
    /* Fact-check markers become numbered source notes in paragraphs and are
       removed elsewhere (lib/echo-sources.js); the flag keeps the article
       noindex while its stored text still carries them. */
    contentBlocks: row.content_blocks
      ? citeVerifyBlocks(usDatesDeep(row.content_blocks))
      : undefined,
    contentParagraphs: row.content_paragraphs
      ? stripVerifyDeep(usDatesDeep(row.content_paragraphs))
      : undefined,
    globeRail: stripVerifyDeep(
      usDatesDeep(row.globe_rail || CURATED_GLOBE_RAILS[row.article_slug] || null),
    ),
    unverified:
      hasVerify(row.article_body) ||
      hasVerify(row.article_title) ||
      hasVerify(row.article_excerpt) ||
      (row.content_blocks ? hasVerify(JSON.stringify(row.content_blocks)) : false),
    tickers: row.tickers || [],
    status: row.article_status,
  };
}

/* Development only: curated rows instead of the database (see devFixtureRows). */
const DEV_FIXTURES =
  process.env.NODE_ENV !== 'production' && process.env.ECHO_DEV_FIXTURES === '1';
async function devRows() {
  return devFixtureRows().sort((a, b) =>
    String(b.published_at).localeCompare(String(a.published_at)),
  );
}

/** All published articles as light cards (newest first). */
export async function getPublishedArticles() {
  if (DEV_FIXTURES) return (await devRows()).map(mapCard);
  const { data, error } = await admin
    .from('echo_articles')
    .select(CARD_COLS)
    .eq('article_status', 'published')
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) {
    console.error('[echo] getPublishedArticles:', error.message);
    return [];
  }
  return (data || []).map(mapCard);
}

/* Search hygiene: an article that still carries editorial fact-check markers
   ("[VERIFY: ...]") is unfinished. It stays readable, but is marked noindex
   and kept out of the sitemap until the markers are resolved, so Google does
   not judge the whole site on draft-quality pages. */
export const UNVERIFIED_MARKER = '[VERIFY';

export function hasUnverifiedMarkers(article) {
  if (article?.unverified) return true;
  try {
    return JSON.stringify(article || {}).includes(UNVERIFIED_MARKER);
  } catch {
    return false;
  }
}

/** Slugs of published articles whose body still holds fact-check markers. */
export async function getUnverifiedArticleSlugs() {
  const { data, error } = await admin
    .from('echo_articles')
    .select('article_slug')
    .eq('article_status', 'published')
    .ilike('article_body', `%${UNVERIFIED_MARKER}%`);
  if (error) {
    console.error('[echo] getUnverifiedArticleSlugs:', error.message);
    return [];
  }
  return (data || []).map((r) => r.article_slug);
}

/** Hub payload: cards + the featured article. */
export async function getHubData() {
  const articles = await getPublishedArticles();
  const featured = articles.find((a) => a.featured) || articles[0] || null;
  return { articles, featured };
}

/**
 * The home page's Chart of the Week: the configured figure, read from the
 * article's own content_blocks. null when the pick is unset, unpublished, or
 * its figure cannot be drawn (the bento then packs without the chart slot).
 */
export async function getChartOfTheWeek() {
  const cfg = CHART_OF_THE_WEEK;
  if (!cfg?.slug) return null;
  const { data, error } = await admin
    .from('echo_articles')
    .select('article_slug, article_title, content_blocks, article_status')
    .eq('article_slug', cfg.slug)
    .maybeSingle();
  if (error || !data || data.article_status !== 'published') return null;
  return buildChartOfTheWeek(cfg, {
    slug: data.article_slug,
    title: data.article_title,
    contentBlocks: data.content_blocks,
  });
}

/** Co-authors credited on an article (by article DB id). */
export async function getCoauthorsForArticle(articleDbId) {
  const { data: links } = await admin
    .from('echo_article_coauthors')
    .select('user_id')
    .eq('article_id', articleDbId);
  const ids = (links || []).map((l) => l.user_id);
  if (!ids.length) return [];
  const { data: profs } = await admin
    .from('profiles')
    .select('id, username, full_name, user_settings')
    .in('id', ids);
  return (profs || []).map((p) => ({
    id: p.id,
    username: p.username || '',
    name: p.user_settings?.display_name || p.full_name || 'Author',
    avatar: p.user_settings?.avatar_url || null,
  }));
}

/** Series summary + ordered parts, flagging the current article. */
async function getSeriesSummary(seriesId, currentSlug) {
  const { data: s } = await admin
    .from('echo_series')
    .select('id, title, slug, description')
    .eq('id', seriesId)
    .maybeSingle();
  if (!s) return null;
  const { data: parts } = await admin
    .from('echo_articles')
    .select('article_slug, article_title, series_order, published_at')
    .eq('series_id', seriesId)
    .eq('article_status', 'published')
    .order('series_order', { ascending: true, nullsFirst: false })
    .order('published_at', { ascending: true });
  return {
    id: s.id,
    title: s.title,
    slug: s.slug,
    description: s.description,
    parts: (parts || []).map((p) => ({
      id: p.article_slug,
      slug: p.article_slug,
      title: p.article_title,
      current: p.article_slug === currentSlug,
    })),
  };
}

/** Full article by slug (any status), with series + co-authors. Side-effect free. */
export async function getArticleBySlug(slug) {
  if (DEV_FIXTURES) {
    const row = (await devRows()).find((r) => r.article_slug === slug);
    if (!row) return null;
    const article = mapFull(row);
    article.coAuthors = [];
    article.series = null;
    return article;
  }
  const { data, error } = await admin
    .from('echo_articles')
    .select('*')
    .eq('article_slug', slug)
    .maybeSingle();
  if (error || !data) return null;
  const article = mapFull(data);
  article.coAuthors = await getCoauthorsForArticle(data.id);
  article.series = data.series_id
    ? await getSeriesSummary(data.series_id, data.article_slug)
    : null;
  return article;
}

/** A series and its published articles, by slug. */
export async function getSeriesBySlug(slug) {
  const { data: s } = await admin.from('echo_series').select('*').eq('slug', slug).maybeSingle();
  if (!s) return null;
  const { data: rows } = await admin
    .from('echo_articles')
    .select(`${CARD_COLS}, series_order`)
    .eq('series_id', s.id)
    .eq('article_status', 'published')
    .order('series_order', { ascending: true, nullsFirst: false })
    .order('published_at', { ascending: false });
  return { series: s, articles: (rows || []).map(mapCard) };
}

/** Series owned by a user (for the editor's series picker). */
export async function listSeriesByOwner(ownerId) {
  const { data } = await admin
    .from('echo_series')
    .select('id, title, slug, description, cover_image_url, created_at')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });
  return data || [];
}

/** Fire-and-forget view increment for a published article (by slug). */
export async function bumpArticleView(slug) {
  try {
    const { data } = await admin
      .from('echo_articles')
      .select('id, view_count')
      .eq('article_slug', slug)
      .maybeSingle();
    if (!data) return;
    await admin
      .from('echo_articles')
      .update({ view_count: (data.view_count || 0) + 1 })
      .eq('id', data.id);
  } catch {
    /* ignore */
  }
}

/** PERSONALIZATION_V2 is the master switch for all vector-ranked Echo surfaces. */
function personalizationV2Enabled() {
  return process.env.PERSONALIZATION_V2 === '1';
}

/**
 * Vector-ranked published cards for a user, via match_echo_articles_for_user.
 * Returns [] (never throws) when the flag is off, the user has no interest
 * vector, or no article embeddings exist yet — every caller falls back to the
 * recency ordering, so the feature is inert until fully provisioned.
 */
export async function getPersonalizedArticles(userId, { excludeSlugs = [], limit = 8 } = {}) {
  if (!personalizationV2Enabled() || !userId) return [];
  const { data, error } = await admin.rpc('match_echo_articles_for_user', {
    p_user_id: userId,
    match_threshold: 0.0,
    match_count: limit,
    exclude_slugs: excludeSlugs,
  });
  if (error || !data?.length) {
    if (error) console.error('[echo] match_echo_articles_for_user:', error.message);
    return [];
  }
  // The RPC returns a thin projection; hydrate full cards and preserve its order.
  const orderedSlugs = data.map((r) => r.article_slug);
  const { data: cards } = await admin
    .from('echo_articles')
    .select(CARD_COLS)
    .in('article_slug', orderedSlugs);
  const bySlug = {};
  for (const row of cards || []) bySlug[row.article_slug] = mapCard(row);
  return orderedSlugs.map((s) => bySlug[s]).filter(Boolean);
}

/**
 * Related (same category) + more (other) published cards, excluding a slug.
 * When a userId is supplied and PERSONALIZATION_V2 is on, the "more" list is
 * reordered by interest-vector similarity (with a recency backfill so it always
 * returns moreLimit items).
 */
export async function getRelatedAndMore(
  category,
  excludeSlug,
  relatedLimit = 3,
  moreLimit = 4,
  userId = null,
) {
  const all = await getPublishedArticles();
  const related = all
    .filter((a) => a.category === category && a.slug !== excludeSlug)
    .slice(0, relatedLimit);
  const relatedSlugs = new Set(related.map((a) => a.slug));

  const recencyMore = all.filter((a) => a.slug !== excludeSlug && !relatedSlugs.has(a.slug));

  let more = recencyMore.slice(0, moreLimit);
  if (userId && personalizationV2Enabled()) {
    const personalized = await getPersonalizedArticles(userId, {
      excludeSlugs: [excludeSlug, ...relatedSlugs],
      limit: moreLimit,
    });
    if (personalized.length) {
      const seen = new Set(personalized.map((a) => a.slug));
      // Personalized first, then recency backfill up to moreLimit.
      more = [...personalized, ...recencyMore.filter((a) => !seen.has(a.slug))].slice(0, moreLimit);
    }
  }

  return { related, more };
}
