'use client';

import { formatPublishedDate } from '@/lib/echo-format';
import { EchoFooterByline } from './EchoFooterByline';
import { EchoFooterSentimentSection } from './EchoFooterSentimentSection';
import { EchoFooterWorthIt } from './EchoFooterWorthIt';
import { EchoFooterReactions } from './EchoFooterReactions';
import { EchoFooterMoreFrom } from './EchoFooterMoreFrom';
import { EchoFooterComments } from './EchoFooterComments';
import './echo-article-footer.css';

export function EchoArticleFooter({
  articleId,
  articleTitle,
  articleAuthor,
  articlePublishedAt,
  articleTracker,
  related,
}) {
  const baseAuthor =
    typeof articleAuthor === 'string'
      ? { name: articleAuthor, initial: articleAuthor.charAt(0).toUpperCase() }
      : articleAuthor || { name: 'Ezana Editorial', initial: 'E' };

  const author = {
    ...baseAuthor,
    date: baseAuthor.date || (articlePublishedAt ? formatPublishedDate(articlePublishedAt) : null),
  };

  return (
    <div className="echo-footer-v3">
      {/* Nov 30 2026: the affectUI Reaction Bar closes the article. */}
      <EchoFooterReactions
        articleId={articleId}
        articleTitle={articleTitle}
        articleTracker={articleTracker}
      />
      <EchoFooterByline author={author} />
      <EchoFooterSentimentSection articleId={articleId} />
      <EchoFooterWorthIt
        articleId={articleId}
        articleTitle={articleTitle}
        articleTracker={articleTracker}
      />
      {/* The article's foot, in this order for every article: more to read, the newsletter, what
          readers said, and a place to answer. */}
      {related}
      <EchoFooterMoreFrom />
      <EchoFooterComments articleId={articleId} />
    </div>
  );
}
