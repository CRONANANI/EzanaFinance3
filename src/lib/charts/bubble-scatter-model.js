/**
 * The geometry of SonarBubbleScatter (components/sonar/charts), kept pure so it can be tested
 * without a browser: frames, domains, scales, bubble radii, the clamped y range and label
 * placement. The wide frame and bubble scale are the Ezana Echo bubble field's
 * (components/echo/figures/EchoBubbleField.jsx), the design benchmark for Sonar scatters.
 */
import { layoutLabels } from './bubble-labels.js';

export const BUBBLE_FRAMES = {
  /* Echo's frame: 680 x 520, padding 92/28/100/62, radius 6 to 38. */
  wide: { W: 680, H: 520, PAD: { l: 92, r: 28, t: 100, b: 62 }, MAX_R: 38, MIN_R: 6 },
  /* Cards narrower than COMPACT_BELOW px: a smaller frame so the same type sizes read larger. */
  compact: { W: 460, H: 440, PAD: { l: 70, r: 16, t: 92, b: 58 }, MAX_R: 26, MIN_R: 5 },
};
export const COMPACT_BELOW = 540;
export const EVEN_R = 9;

/**
 * points: [{ key?, label, x, y, z?, tone?, showLabel?, title? }]. Points without finite x and
 * y (or x <= 0 on a log axis) are left out, never drawn at zero. With a size label and at least
 * one positive z, bubble AREA encodes z (radius on a square-root scale, as Echo); otherwise
 * every bubble has evenRadius.
 */
export function bubbleScatterModel(
  points = [],
  {
    frame = BUBBLE_FRAMES.wide,
    xLog = false,
    yDomain = null,
    xThreshold = null,
    yThreshold = null,
    zLabel = null,
    evenRadius = EVEN_R,
  } = {},
) {
  const F = frame;
  const { W, H, PAD } = F;
  const hasZ = zLabel != null && points.some((p) => p.z > 0);
  const tx = (v) => (xLog ? Math.log10(v) : v);
  const pts = points.filter(
    (p) => Number.isFinite(p.x) && Number.isFinite(p.y) && (!xLog || p.x > 0),
  );
  const xs = pts.map((p) => tx(p.x));
  const ys = pts.map((p) => (yDomain ? Math.min(yDomain.max, Math.max(yDomain.min, p.y)) : p.y));
  if (xThreshold != null) xs.push(tx(xThreshold));
  if (yThreshold != null) ys.push(yThreshold);
  const rawX0 = Math.min(...xs);
  const rawX1 = Math.max(...xs);
  const rawY0 = Math.min(...ys);
  const rawY1 = Math.max(...ys);
  const xPad = (rawX1 - rawX0 || 1) * 0.08;
  const yPad = (rawY1 - rawY0 || 1) * 0.08;
  const x0 = rawX0 - xPad;
  const x1 = rawX1 + xPad;
  const y0 = rawY0 - yPad;
  const y1 = rawY1 + yPad;
  const sx = (v) => PAD.l + ((tx(v) - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const sy = (v) => H - PAD.b - ((v - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const maxZ = Math.max(...pts.map((p) => p.z || 0), 1);
  const sr = (v) =>
    hasZ ? Math.max(F.MIN_R, Math.sqrt(Math.max(v || 0, 0) / maxZ) * F.MAX_R) : evenRadius;
  const bubbles = pts.map((p, i) => {
    const yc = yDomain ? Math.min(yDomain.max, Math.max(yDomain.min, p.y)) : p.y;
    return {
      key: p.key ?? `${p.label}-${i}`,
      label: p.label,
      showLabel: p.showLabel !== false,
      tone: p.tone || 'match',
      title: `${p.title || p.label}${yc !== p.y ? ' (beyond the y range, drawn at its edge)' : ''}`,
      cx: sx(p.x),
      cy: sy(yc),
      r: sr(p.z),
    };
  });
  /* Largest first, so small bubbles draw on top and stay visible. */
  bubbles.sort((a, b) => b.r - a.r);
  /* A dense cloud (some points unlabelled): only labelled bubbles block a label, so names
     sit by their points instead of being pushed out with long leaders; a halo keeps them
     legible over the cloud. Otherwise every bubble is an obstacle, as in Echo. */
  const cloud = bubbles.some((b) => !b.showLabel);
  const labels = layoutLabels(
    bubbles,
    { l: PAD.l + 2, r: W - 4, t: PAD.t + 2, b: H - PAD.b - 2 },
    { obstacles: cloud ? bubbles.filter((b) => b.showLabel) : bubbles },
  );
  const mid = (a, b) => (a + b) / 2;
  const xTicks = [x0, mid(x0, x1), x1].map((v) => (xLog ? 10 ** v : v));
  const yTicks = [y0, mid(y0, y1), y1];
  return {
    hasZ,
    bubbles,
    labels,
    cloud,
    sx,
    sy,
    xTicks,
    yTicks,
    x0,
    x1,
    y0,
    y1,
    tx,
    count: pts.length,
  };
}
