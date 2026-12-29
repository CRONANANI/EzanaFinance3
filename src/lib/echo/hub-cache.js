/**
 * The Echo home's data, server side and cached. One read of the published
 * cards and the Chart of the Week, trimmed to the fields the home reads, held
 * in the data cache for five minutes and busted by revalidateTag(ECHO_HUB_TAG, { expire: 0 })
 * on reseed, archive / republish and article writes. View counts on the home
 * may be up to five minutes stale.
 *
 * Local images that are not in public/ are removed AFTER the cache, never before it
 * (Dec 28 2026). The cache outlives a deployment, and the list of files belongs to one: while
 * a new hero image was going live, the outgoing deployment did not know the file, cached the
 * story without it, and the new deployment then served a home hero with no picture.
 */
import { unstable_cache } from 'next/cache';
import { getHubData, getChartOfTheWeek } from '@/lib/echo-data';
import { getArchivedArticleIds } from '@/lib/echo-article-status';
import PUBLIC_IMAGES from '@/lib/echo/public-images.json';

export const ECHO_HUB_TAG = 'echo-hub';

const present = new Set(PUBLIC_IMAGES);
/** A local image that is not in public/ becomes null, so the packer lays out a
 *  text tile instead of an empty picture box. Remote URLs pass through. */
const keep = (src) =>
  typeof src === 'string' && src && (!src.startsWith('/') || present.has(src)) ? src : null;

/** Only the fields the Echo home (toStory, hero pick, filters, search) reads. */
function slim(card) {
  return {
    id: card.id,
    title: card.title,
    excerpt: card.excerpt,
    author: card.author || null,
    category: card.category,
    subcategory: card.subcategory || null,
    readTime: card.readTime,
    publishedAt: card.publishedAt,
    views: card.views,
    geos: card.geos,
    tags: card.tags,
    tickers: card.tickers,
    featured: card.featured,
    articleOfMonth: card.articleOfMonth || null,
    heroImage: card.heroImage?.src
      ? {
          src: card.heroImage.src,
          alt: card.heroImage?.alt || '',
          position: card.heroImage?.position || null,
          display: card.heroImage?.display === 'inset' ? 'inset' : null,
        }
      : null,
    coverImage: card.coverImage || null,
  };
}

/** The card with only the images this deployment has. */
export const withPresentImages = (card) => ({
  ...card,
  heroImage: keep(card.heroImage?.src) ? card.heroImage : null,
  coverImage: keep(card.coverImage),
});

const readHub = unstable_cache(
  async () => {
    const [{ articles }, chart, archived] = await Promise.all([
      getHubData(),
      getChartOfTheWeek().catch(() => null),
      getArchivedArticleIds().catch(() => []),
    ]);
    const archivedIds = new Set((archived || []).map((a) => a.article_id));
    return {
      articles: articles.filter((a) => !archivedIds.has(a.id)).map(slim),
      chart: chart && !archivedIds.has(chart.slug) ? chart : null,
    };
  },
  // v3 (Dec 28 2026): image paths are cached as written. A new key keeps an old payload,
  // with images already removed, from being served after deploy.
  ['echo-hub-v3'],
  { revalidate: 300, tags: [ECHO_HUB_TAG] },
);

/** Published, non-archived cards plus the Chart of the Week. */
export async function getEchoHubCached() {
  const hub = await readHub();
  return { ...hub, articles: hub.articles.map(withPresentImages) };
}
