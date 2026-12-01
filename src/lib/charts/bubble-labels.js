/**
 * Bubble-chart label placement, shared by the Echo bubble field (the design benchmark) and
 * Sonar's bubble scatter. Moved here unchanged from EchoBubbleField (Nov 30 2026) so both
 * draw labels the same way: every label where it overlaps no other label and no other bubble,
 * inside the plot; a label set away from its bubble gets a leader line. Deterministic.
 */
/* Label geometry for collision checks: 13-unit mono text, budgeted at 0.64em
   a glyph so the box is never narrower than the painted text. */
export const LABEL_FS = 13;
export const CHAR_W = LABEL_FS * 0.64;
export const LABEL_H = 16;

const rectsOverlap = (a, b, gap = 3) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/* Does a label box overlap a circle (with a little air)? */
function hitsCircle(r, c, gap = 2) {
  const nx = Math.max(r.x, Math.min(c.cx, r.x + r.w));
  const ny = Math.max(r.y, Math.min(c.cy, r.y + r.h));
  const dx = c.cx - nx;
  const dy = c.cy - ny;
  return dx * dx + dy * dy < (c.r + gap) * (c.r + gap);
}

/* Shortest distance from a point to a segment. */
function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/* Does a segment pass through a box (sampled; boxes are a few glyphs)? */
function segHitsRect(l, q, gap = 2) {
  for (let k = 0; k <= 24; k += 1) {
    const t = k / 24;
    const x = l.x1 + (l.x2 - l.x1) * t;
    const y = l.y1 + (l.y2 - l.y1) * t;
    if (x > q.x - gap && x < q.x + q.w + gap && y > q.y - gap && y < q.y + q.h + gap) return true;
  }
  return false;
}

/* The leader from a bubble to its label box: from the bubble's edge to the
   nearest point of the box. */
export function leaderFor(b, r) {
  const tx = Math.max(r.x, Math.min(b.cx, r.x + r.w));
  const ty = Math.max(r.y, Math.min(b.cy, r.y + r.h));
  const ang = Math.atan2(ty - b.cy, tx - b.cx);
  return { x1: b.cx + Math.cos(ang) * b.r, y1: b.cy + Math.sin(ang) * b.r, x2: tx, y2: ty };
}

/**
 * Places every label where it overlaps no other label and no other bubble,
 * inside the plot (Nov 18 2026: a tight cluster of bubbles used to stack
 * its names on top of one another). Largest bubbles are placed first. Each
 * label tries the spots touching its bubble (above, below, right, left),
 * then spots further out in widening rings; a label set away from its
 * bubble gets a leader line. Deterministic for a given set of points.
 *
 * `obstacles` (default: every bubble) are the bubbles a label must not cover; Sonar passes the
 * labelled bubbles only for a dense cloud of unlabelled context points. `reserved` (default
 * none) are boxes already taken by text the chart draws itself.
 */
export function layoutLabels(
  bubbles,
  bounds,
  { charW = CHAR_W, labelH = LABEL_H, obstacles = bubbles, reserved = [] } = {},
) {
  /* Reserved boxes (another label the chart draws itself, such as a zone's name) are treated
     as already-placed labels: no point label or leader may cross them. */
  const placed = [...reserved];
  /* A bubble with showLabel false is an obstacle but gets no label (Sonar: dense clouds). */
  const order = [...bubbles]
    .filter((b) => b.label && b.showLabel !== false)
    .sort((a, b) => b.r - a.r || (a.label < b.label ? -1 : 1));
  const out = new Map();
  for (const b of order) {
    const w = b.label.length * charW + 4;
    const h = labelH;
    const near = [
      { x: b.cx - w / 2, y: b.cy - b.r - 6 - h },
      { x: b.cx - w / 2, y: b.cy + b.r + 4 },
      { x: b.cx + b.r + 6, y: b.cy - h / 2 },
      { x: b.cx - b.r - 6 - w, y: b.cy - h / 2 },
    ].map((r) => ({ ...r, w, h, leader: false }));
    const far = [];
    for (let ring = 1; ring <= 28; ring += 1) {
      const d = b.r + 8 + ring * 12;
      for (const [ux, uy] of [
        [1, 0],
        [1, -0.5],
        [1, 0.5],
        [1, -1],
        [1, 1],
        [0, -1],
        [0, 1],
        [-1, 0],
        [-1, -0.5],
        [-1, 0.5],
        [-1, -1],
        [-1, 1],
      ]) {
        const ax = b.cx + ux * d;
        const ay = b.cy + uy * d;
        far.push({
          x: ux > 0 ? ax : ux < 0 ? ax - w : ax - w / 2,
          y: ay - h / 2,
          w,
          h,
          leader: true,
        });
      }
    }
    const inside = (r) =>
      r.x >= bounds.l && r.x + r.w <= bounds.r && r.y >= bounds.t && r.y + r.h <= bounds.b;
    const free = (r) =>
      inside(r) &&
      !placed.some((q) => rectsOverlap(r, q)) &&
      !obstacles.some((o) => o !== b && hitsCircle(r, o)) &&
      !(r.leader && hitsCircle(r, b)) &&
      /* A leader may not run through another bubble or another label. */
      !(
        r.leader &&
        (() => {
          const l = leaderFor(b, r);
          return (
            obstacles.some(
              (o) => o !== b && segDist(o.cx, o.cy, l.x1, l.y1, l.x2, l.y2) < o.r + 1,
            ) || placed.some((q) => segHitsRect(l, q))
          );
        })()
      );
    /* Boxed in on every side: let the leader cross a bubble rather than
       let two names overlap. */
    const roomy = (r) =>
      inside(r) &&
      !placed.some((q) => rectsOverlap(r, q)) &&
      !obstacles.some((o) => o !== b && hitsCircle(r, o)) &&
      !hitsCircle(r, b);
    /* Last resort: the in-bounds spot with the least overlap, never a blind
       default on top of something. */
    const cost = (r) => {
      if (!inside(r)) return Infinity;
      let c = 0;
      for (const q of placed) if (rectsOverlap(r, q)) c += 10;
      for (const o of obstacles) if (o !== b && hitsCircle(r, o)) c += 3;
      if (hitsCircle(r, b)) c += 1;
      return c;
    };
    const fallback = () => {
      let best = near[0];
      let bestC = Infinity;
      for (const r of [...near, ...far]) {
        const c = cost(r);
        if (c < bestC) {
          best = r;
          bestC = c;
        }
      }
      return best;
    };
    const pick = near.find(free) || far.find(free) || far.find(roomy) || fallback();
    placed.push(pick);
    out.set(b.key, pick);
  }
  return out;
}
