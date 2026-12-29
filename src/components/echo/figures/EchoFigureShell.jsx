'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The frame every Echo figure sits in. It owns the number and title, the description, the
 * hint, the space around the figure, the detail region under the chart, the source and the
 * method note. A chart draws only itself, and sets no outer margin or heading of its own.
 *
 *   figureLabel   "FIG. 1 · THE NINE, ON ONE BASIS"
 *   kicker        what is drawn, and in which unit
 *   hint          one line on how to read it, or the finding
 *   description   optional; what a reader who cannot see the chart needs to know
 *   detail        what opened from the chart (a dossier, a record). Always under the whole
 *                 chart, never beside a bar and never in a modal
 *   method        optional note on how the numbers were made
 *   source        required for a new figure
 *
 * The figure fades in the first time it is on screen. The observer fires once. Without one,
 * or with reduced motion, it is simply there.
 */
export function EchoFigureShell({
  figureLabel,
  kicker,
  hint,
  description,
  detail,
  method,
  source,
  children,
}) {
  const rootRef = useRef(null);
  const [revealed, setRevealed] = useState(false);
  const [wide, setWide] = useState(false);

  /* The swipe hint is a fact, not a guess from the screen size: it shows only while something
     in the figure is wider than its column. */
  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () =>
      setWide(
        [...node.querySelectorAll('.echo-fig-scroll, .echo-scrolly-chartcol')].some(
          (e) => e.scrollWidth > e.clientWidth + 1,
        ),
      );
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return undefined;
    }
    /* A share of the figure would never be reached by one several screens tall, so this
       waits for its top edge to be a little way up the window instead. */
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <figure ref={rootRef} className={`echo-fig${revealed ? ' is-revealed' : ''}`}>
      {figureLabel && <h4 className="echo-fig-label">{figureLabel}</h4>}
      {kicker && <p className="echo-fig-kicker">{kicker}</p>}
      {hint && <p className="echo-fig-hint">{hint}</p>}
      {description && <p className="sr-only">{description}</p>}
      <div className="echo-fig-scroll">{children}</div>
      {wide ? (
        <span className="echo-fig-swipe" aria-hidden="true">
          Swipe the chart sideways to see all of it
        </span>
      ) : null}
      {detail}
      {(source || method) && (
        <figcaption className="echo-fig-source">
          {source ? <>Source: {source}</> : null}
          {method ? <span className="echo-fig-method">Method: {method}</span> : null}
        </figcaption>
      )}
    </figure>
  );
}
