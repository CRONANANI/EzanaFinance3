'use client';

import { useEffect, useRef } from 'react';

const GAP = 24;

/**
 * Keep a side column in view while the page scrolls, with no scrollbar of its own. A column
 * shorter than the window sticks under the top bar. A taller one scrolls with the page until its
 * last card is in view, then holds there, so nothing in it is ever out of reach.
 * Returns a ref; the stylesheet reads --sticky-top (and turns sticky off on small screens).
 */
export function useStickyColumn() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const set = () => {
      const nav =
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--navbar-height'),
        ) || 64;
      const top = Math.min(nav + GAP, window.innerHeight - el.offsetHeight - GAP);
      el.style.setProperty('--sticky-top', `${Math.round(top)}px`);
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    window.addEventListener('resize', set);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', set);
    };
  }, []);
  return ref;
}
