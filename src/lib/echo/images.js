/**
 * Every Ezana Echo picture, wherever it appears (Dec 28 2026): how big each placement is, how
 * finely it is encoded, and what size the browser is told to fetch. Used by EchoImage
 * (components/echo/EchoImage.jsx); no component sets its own `sizes` or `quality`.
 *
 * One conversion only: the master in public/ goes through the Next.js optimiser to the reader.
 * Never commit a compressed copy as the master, or it is compressed twice.
 *
 * `boxes` are the measured boxes, smallest screen first: { max } is the widest window the box
 * applies to (none on the last), `vw` or `px` its width, `ratio` its width over its height.
 * A picture that covers a box of another shape is drawn wider than the box and cropped, so
 * echoImageSizes() widens the request by that much. Without it a wide photo in a tall phone
 * hero arrives at half the pixels it needs.
 *
 * quality is the WebP scale. 92 for the three heroes: on real Echo art it matched or beat the
 * old AVIF setting and converts about twenty times faster, so a new hero is not blank on its
 * first visit. Guide: .claude/skills/ezana-echo/SKILL.md.
 */
import PUBLIC_IMAGES from '@/lib/echo/public-images.json';

export const ECHO_PLACEMENTS = {
  /* The lead story on the signed-in Home page. */
  'home-hero': {
    quality: 92,
    minWidth: 1280,
    boxes: [
      { max: 639, vw: 100, ratio: 1.6 },
      { max: 959, vw: 50, ratio: 1.6 },
      { max: 1700, vw: 37, ratio: 1.6 },
      { px: 640, ratio: 1.6 },
    ],
  },
  /* Article of the Month on the Echo home, edge to edge. */
  'echo-hero': {
    quality: 92,
    minWidth: 1920,
    boxes: [
      { max: 767, vw: 100, ratio: 0.85 },
      { max: 1199, vw: 100, ratio: 1.45 },
      { vw: 100, ratio: 2.2 },
    ],
  },
  /* The picture at the top of an article; it bleeds to the window's right edge. */
  'article-hero': {
    quality: 92,
    minWidth: 1600,
    boxes: [
      { max: 600, vw: 100, ratio: 1.33 },
      { max: 1024, vw: 100, ratio: 1.6 },
      { vw: 50, ratio: 1.77 },
    ],
  },
  /* The featured article on the Community page. */
  'community-hero': {
    quality: 90,
    minWidth: 1280,
    boxes: [
      { max: 1023, vw: 100, ratio: 2.33 },
      { max: 1700, vw: 40, ratio: 1.5 },
      { px: 680, ratio: 1.5 },
    ],
  },
  'article-inline': { quality: 92, minWidth: 1440, boxes: [{ max: 768, vw: 100 }, { px: 720 }] },
  'featured-card': {
    quality: 88,
    minWidth: 960,
    boxes: [
      { max: 640, vw: 100, ratio: 1.5 },
      { px: 384, ratio: 1.33 },
    ],
  },
  'article-card': {
    quality: 86,
    minWidth: 640,
    boxes: [
      { max: 640, px: 128, ratio: 1.33 },
      { px: 320, ratio: 1.5 },
    ],
  },
  /* Under an article: "Related articles". */
  'related-card': {
    quality: 86,
    minWidth: 480,
    boxes: [
      { max: 767, px: 128, ratio: 1.5 },
      { px: 240, ratio: 1.5 },
    ],
  },
  thumbnail: {
    quality: 82,
    minWidth: 320,
    boxes: [
      { max: 767, px: 128, ratio: 1.33 },
      { px: 168, ratio: 1.27 },
    ],
  },
};

/** { width, height } of a picture in public/, or null for one that is remote or missing. */
export function echoImageSize(src) {
  const s = PUBLIC_IMAGES[src];
  return s ? { width: s[0], height: s[1] } : null;
}

/** The path if the reader can load it (remote, or really in public/), else null. */
export function presentImage(src) {
  if (typeof src !== 'string' || !src) return null;
  return !src.startsWith('/') || PUBLIC_IMAGES[src] ? src : null;
}

/** The `sizes` attribute for a picture in a placement, allowing for the crop. */
export function echoImageSizes(placement, src) {
  const own = echoImageSize(src);
  const shape = own ? own.width / own.height : 1.6;
  return ECHO_PLACEMENTS[placement].boxes
    .map(({ max, vw, px, ratio }) => {
      const wide = Math.max(1, ratio ? shape / ratio : 1);
      const width = vw ? `${Math.ceil(vw * wide)}vw` : `${Math.ceil(px * wide)}px`;
      return max ? `(max-width: ${max}px) ${width}` : width;
    })
    .join(', ');
}
