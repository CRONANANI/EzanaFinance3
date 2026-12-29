'use client';

import { EXPLANATION_ID, useKeywordPopup } from '@/components/echo/EchoKeywordContext';
import { EchoSourceRef } from '@/components/echo/EchoSourceRef';
import { parseKeywords } from '@/components/echo/parseKeywords';
import { getKeywordById } from '@/lib/echo-keywords';

/** One paragraph: text, numbered sources, people and highlighted terms. */
export function EchoParagraph({ text }) {
  const tokens = parseKeywords(text);
  const { activeKeywordId, openKeyword, closeKeyword } = useKeywordPopup();

  return (
    <p>
      {tokens.map((token, i) => {
        if (token.type === 'text') return <span key={i}>{token.content}</span>;

        // Numbered source reference (lib/echo-sources.js).
        if (token.type === 'source') {
          return <EchoSourceRef key={i} n={token.n} note={token.note} />;
        }

        // Person mention — emphasized span + scroll anchor for the Metadata sidebar.
        if (token.type === 'person') {
          return (
            <span
              key={i}
              id={`echo-anchor-person-${token.personId}`}
              className="echo-person"
              data-entity-type="person"
              data-entity-id={token.personId}
            >
              {token.display}
            </span>
          );
        }

        // Term / keyword — green span + scroll anchor. Anchors every marked token;
        // authors mark each id once (first mention) so anchor ids stay unique.
        const anchorId = `echo-anchor-term-${token.keywordId}`;
        const keyword = getKeywordById(token.keywordId);
        if (!keyword) {
          // Marked term with no popup entry yet: still green + a scroll target.
          return (
            <span
              key={i}
              id={anchorId}
              className="echo-term"
              data-entity-type="term"
              data-entity-id={token.keywordId}
            >
              {token.display}
            </span>
          );
        }
        const isActive = activeKeywordId === token.keywordId;
        return (
          <button
            key={i}
            id={anchorId}
            type="button"
            className={`ekp-keyword-span ${isActive ? 'is-active' : ''}`}
            data-native-button
            aria-expanded={isActive}
            aria-controls={isActive ? EXPLANATION_ID : undefined}
            onClick={(e) =>
              isActive
                ? closeKeyword()
                : openKeyword(token.keywordId, e.currentTarget, keyword.term)
            }
            data-keyword-id={token.keywordId}
          >
            {token.display}
          </button>
        );
      })}
    </p>
  );
}
