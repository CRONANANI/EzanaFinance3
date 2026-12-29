'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { ECHO_PLACEMENTS, echoImageSize, echoImageSizes } from '@/lib/echo/images';

const HEROES = new Set(['home-hero', 'echo-hero', 'article-hero']);

/**
 * The one way to draw an Ezana Echo picture. Say where it is (`placement`, see
 * lib/echo/images.js) and it takes the right size, quality and loading for that place.
 *
 * It fills its parent, which sets the box (position: relative and a size or aspect ratio), and
 * is cropped around `position`, never stretched. `inline` keeps the picture's own shape
 * instead. `priority` is for the one picture a page opens on.
 *
 * A hero shows a small copy of itself until the full one is ready; the copy is removed on load,
 * so nothing soft stays behind. If a picture cannot load, `fallback` takes its place.
 *
 * @param {{ placement: string, src: string, alt?: string, position?: string|null,
 *   priority?: boolean, inline?: boolean, className?: string, fallback?: React.ReactNode }} props
 */
export function EchoImage({
  placement,
  src,
  alt = '',
  position = null,
  priority = false,
  inline = false,
  className,
  fallback = null,
}) {
  const [state, setState] = useState('loading');
  useEffect(() => setState('loading'), [src]);
  if (!src || state === 'failed') return fallback;

  const remote = /^https?:/.test(src);
  const own = inline ? echoImageSize(src) : null;
  /* Vectors and unknown shapes are served as they are. */
  if (inline && !own) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={className} loading="lazy" decoding="async" />;
  }
  const focal = position || '50% 50%';
  const preview = HEROES.has(placement) && !remote && state === 'loading';
  return (
    <Image
      src={src}
      alt={alt}
      {...(inline ? own : { fill: true })}
      sizes={echoImageSizes(placement, src)}
      quality={ECHO_PLACEMENTS[placement].quality}
      priority={priority}
      /* A remote host may not be on the optimiser's list; it must not break the page. */
      unoptimized={remote}
      className={className}
      onLoad={() => setState('ready')}
      onError={() => setState('failed')}
      style={{
        ...(inline ? null : { objectFit: 'cover', objectPosition: focal }),
        ...(preview
          ? {
              backgroundImage: `url("/_next/image?url=${encodeURIComponent(src)}&w=640&q=75")`,
              backgroundSize: 'cover',
              backgroundPosition: focal,
            }
          : null),
      }}
    />
  );
}

export default EchoImage;
