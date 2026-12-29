import Image from 'next/image';
import Link from 'next/link';
import { articleEyebrow, articleHeaderImage } from '@/lib/echo/article-header';

/**
 * Three more articles under the footer, each with the same picture the Echo home shows for
 * it. An article without a picture keeps the space, so titles line up across the row.
 */
export function EchoRelatedArticles({ articles }) {
  if (!articles?.length) return null;
  return (
    <section className="echo-related" aria-labelledby="echo-related-title">
      <div className="echo-related__head">
        <h2 id="echo-related-title">Related articles</h2>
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
                    <Image
                      src={image.src}
                      alt=""
                      fill
                      unoptimized={/^https?:\/\//.test(image.src)}
                      sizes="(max-width: 767px) 40vw, 240px"
                      style={{ objectFit: 'cover', objectPosition: image.position || '50% 50%' }}
                    />
                  ) : null}
                </span>
                <span className="echo-related__text">
                  <span className="echo-related__kicker">{articleEyebrow(a).primary}</span>
                  <span className="echo-related__title">{a.title}</span>
                  <span className="echo-related__meta">{a.readTime} min read</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
