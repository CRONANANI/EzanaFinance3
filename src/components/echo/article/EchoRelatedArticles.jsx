import Link from 'next/link';
import { EchoImage } from '@/components/echo/EchoImage';
import { formatPublishedDate } from '@/lib/echo-format';
import { articleEyebrow, articleHeaderImage } from '@/lib/echo/article-header';

/**
 * Three more articles at the head of the article's foot, each with the same picture the Echo home shows for
 * it. An article without a picture keeps the space, so titles line up across the row.
 */
export function EchoRelatedArticles({ articles }) {
  if (!articles?.length) return null;
  return (
    <section className="echo-related" aria-labelledby="echo-related-title">
      <div className="echo-related__head">
        <h2 id="echo-related-title">More from Ezana Echo</h2>
        <Link href="/ezana-echo">
          View all <i className="bi bi-arrow-right" aria-hidden />
        </Link>
      </div>
      <ul className="echo-related__grid">
        {articles.map((a) => {
          const image = articleHeaderImage(a);
          return (
            <li key={a.id}>
              <Link href={`/ezana-echo/${a.id}`} className="echo-related__item">
                <span className="echo-related__media">
                  {image ? (
                    <EchoImage placement="related-card" src={image.src} position={image.position} />
                  ) : null}
                </span>
                <span className="echo-related__text">
                  <span className="echo-related__kicker">{articleEyebrow(a).primary}</span>
                  <span className="echo-related__title">{a.title}</span>
                  <span className="echo-related__meta">
                    {a.publishedAt ? `${formatPublishedDate(a.publishedAt)} · ` : ''}
                    {a.readTime} min read
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
