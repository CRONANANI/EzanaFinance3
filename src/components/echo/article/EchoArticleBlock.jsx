'use client';

import { EchoImage } from '@/components/echo/EchoImage';
import { headingId } from '@/lib/echo/heading-id';
import { isFigureType } from '@/lib/echo/figures/registry';
import { EchoFigureRenderer } from '@/components/echo/figures/EchoFigureRenderer';
import { EchoCtaCallout } from '@/components/echo/EchoCtaCallout';
import { EchoLinkList } from '@/components/echo/EchoLinkList';
import { EchoEditorialCallout } from './EchoEditorialCallout';
import { EchoParagraph } from './EchoParagraph';

/**
 * One block of an article. Prose and editorial blocks are here; everything else has to be in
 * the figure registry. An unknown type draws nothing.
 */
export function EchoArticleBlock({ block }) {
  if (isFigureType(block?.type)) return <EchoFigureRenderer block={block} />;
  switch (block?.type) {
    case 'paragraph':
      return <EchoParagraph text={block.text} />;

    case 'heading': {
      const Tag = block.level === 3 ? 'h3' : 'h2';
      return (
        <Tag id={headingId(block.text)} className={`echo-article-${Tag}`}>
          {block.text}
        </Tag>
      );
    }

    case 'callout':
      return (
        <EchoEditorialCallout
          label={block.label || block.title}
          value={block.value}
          context={block.context || block.text}
        />
      );

    case 'stat-grid':
      /* Exactly four tiles, and every tile keeps all three rows so they line up. */
      return (
        <div className="echo-stat-grid" role="list">
          {(block.stats || []).slice(0, 4).map((s, i) => (
            <div key={i} className="echo-stat-tile" role="listitem">
              <div className="echo-stat-label">{s.label}</div>
              <div className="echo-stat-value">{s.value}</div>
              <div className={`echo-stat-change${s.change ? '' : ' echo-stat-change--empty'}`}>
                {s.change || '\u00a0'}
              </div>
            </div>
          ))}
        </div>
      );

    case 'quote':
      return (
        <blockquote className="echo-pullquote">
          <p>{block.text}</p>
          {block.source && <cite>{block.source}</cite>}
        </blockquote>
      );

    case 'image':
      return (
        <figure className={`echo-inline-image${block.plate ? ' echo-inline-image--plate' : ''}`}>
          <EchoImage
            inline
            placement="article-inline"
            src={block.src}
            alt={block.alt || ''}
            className="echo-inline-image-img"
          />
          {block.caption && (
            <figcaption className="echo-inline-image-caption">{block.caption}</figcaption>
          )}
        </figure>
      );

    case 'cta-callout':
      return <EchoCtaCallout block={block} />;

    case 'link-list':
      return <EchoLinkList {...block} />;

    default:
      return null;
  }
}
