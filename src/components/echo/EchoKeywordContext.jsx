'use client';

import { createContext, useContext, useState, useCallback, useMemo } from 'react';

const Ctx = createContext(null);

/** The one explanation card's id, for aria-controls on every highlighted term. */
export const EXPLANATION_ID = 'echo-explanation';

export function EchoKeywordProvider({ children, articleTracker = null }) {
  const [activeKeywordId, setActiveKeywordId] = useState(null);
  const [anchorElement, setAnchorElement] = useState(null);

  const openKeyword = useCallback(
    (keywordId, element, keywordTerm) => {
      setActiveKeywordId(keywordId);
      setAnchorElement(element);
      if (articleTracker?.recordKeywordClick) {
        articleTracker.recordKeywordClick(keywordId, keywordTerm);
      }
    },
    [articleTracker],
  );

  const closeKeyword = useCallback(() => {
    setActiveKeywordId(null);
    setAnchorElement(null);
  }, []);

  const value = useMemo(
    () => ({ activeKeywordId, anchorElement, openKeyword, closeKeyword }),
    [activeKeywordId, anchorElement, openKeyword, closeKeyword],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useKeywordPopup() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useKeywordPopup must be used inside EchoKeywordProvider');
  return ctx;
}
