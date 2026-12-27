'use client';

/**
 * Sonar Companion contexts (Nov 28 2026), in their own module so the provider, the
 * launcher, the window and pages can share them without import cycles.
 */
import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react';

export const CompanionCtx = createContext(null);
/* What a page registers (setters) and what it registered (values), apart, so registering never
   re-renders the page that registers. */
export const PageCtx = createContext(null);
export const PageValuesCtx = createContext({ descriptor: null, facts: null });

/**
 * SonarPageProvider (Dec 27 2026): holds the page's descriptor and facts. It is tiny and has
 * no Sonar code, so a layout with signed-out visitors (the dataset pages) can wrap its pages
 * in it and load the Companion beside them only for members.
 */
export function SonarPageProvider({ children }) {
  const [descriptor, setDescriptor] = useState(null);
  const [facts, setFacts] = useState(null);
  const set = useMemo(() => ({ setDescriptor, setFacts }), []);
  const values = useMemo(() => ({ descriptor, facts }), [descriptor, facts]);
  return createElement(
    PageCtx.Provider,
    { value: set },
    createElement(PageValuesCtx.Provider, { value: values }, children),
  );
}

export function useSonarCompanion() {
  return useContext(CompanionCtx);
}

/**
 * A page can tell the Companion more than its route does (the selected security, the open
 * pitch). The descriptor is a hint for suggestions; the server checks every id again.
 */
export function useSonarPageContext(descriptor) {
  useRegister(useContext(PageCtx)?.setDescriptor, descriptor);
}

/**
 * What the page has already loaded and that decides which questions fit: how many holdings it
 * shows, the largest weight, the company an article is about. Leave a value null until it has
 * loaded. Facts choose a question and stay in the browser: they are never sent or logged.
 *   { holdings, topWeight (0 to 1), funds, subject: { type, id, symbol, name },
 *     metrics: { [id]: figure } }   built by lib/sonar/companion/page-findings.js
 */
export function useSonarPageFacts(facts) {
  useRegister(useContext(PageCtx)?.setFacts, facts);
}

function useRegister(set, value) {
  const key = JSON.stringify(value || null);
  useEffect(() => {
    /* Nothing to say yet: another part of the page may already have said it. */
    if (!set || value == null) return undefined;
    set(value);
    return () => set(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set, key]);
}
