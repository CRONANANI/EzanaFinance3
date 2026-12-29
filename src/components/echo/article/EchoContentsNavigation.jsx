'use client';

import { useEffect, useMemo, useState } from 'react';
import { headingId } from '@/lib/echo/heading-id';

/* Sticky CONTENTS rail — derives its sections from the article's own level-2
   heading blocks (zero per-article configuration; every existing and future
   article gets it automatically). Scroll-spy is a deterministic scroll-position
   tracker (see below). Renders nothing for legacy paragraph-only articles or
   single-section pieces. */
export function EchoContentsNavigation({ blocks }) {
  const sections = useMemo(
    () =>
      (Array.isArray(blocks) ? blocks : [])
        .filter((b) => b.type === 'heading' && b.level !== 3)
        .map((b) => ({ id: headingId(b.text), label: b.text })),
    [blocks],
  );
  const [active, setActive] = useState(sections[0]?.id || null);

  // Deterministic scroll-spy: the active section is the LAST heading whose top
  // sits above the 40%-viewport line. Unlike an IntersectionObserver band (which
  // only fires when a heading element crosses it), this is correct on initial
  // load, after hash deep-links, during fast/smooth scrolls, and at the very
  // bottom of the page. rAF-throttled; passive listeners.
  useEffect(() => {
    if (typeof window === 'undefined' || sections.length < 2) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = window.innerHeight * 0.4;
      let current = sections[0].id;
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= line) current = s.id;
        else if (el) break; // headings are in document order — first one below the line ends the scan
      }
      // Pin the last section once the page is scrolled to (or past) the bottom.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        current = sections[sections.length - 1].id;
      }
      setActive((prev) => (prev === current ? prev : current));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update(); // correct highlight immediately on mount / hash navigation
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [sections]);

  if (sections.length < 2) return null;

  const scrollTo = (e, id) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    setActive(id);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav className="echo-contents" aria-label="Article contents">
      <p className="echo-contents-head">Contents</p>
      <ul>
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              className={active === s.id ? 'is-active' : ''}
              onClick={(e) => scrollTo(e, s.id)}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
