/**
 * Collision dodge for dot charts (Dec 2026, Event Horizon and Price
 * conviction). Dots are placed largest first; a dot that would overlap one
 * already placed moves to the nearest free spot within `maxDx` / `maxDy`
 * pixels of its true position, searching outward in small steps. If no free
 * spot exists inside that box it keeps its true position (a dense cluster
 * stays visibly dense rather than drifting away from its value). Pass
 * `overflow: 'least'` to instead take the least-overlapping spot in the box.
 *
 * Pure and deterministic, so the same data always draws the same picture.
 * Callers keep exact values in tooltips, tables and labels; the offset only
 * separates marks that would otherwise hide each other.
 *
 * points: [{ x, y, r, ...rest }] in pixels
 * returns the same objects in the same order with `dx`, `dy` (the offset) and
 * `px`, `py` (the drawn position).
 */
export function dodge(points, { maxDx = 8, maxDy = 8, pad = 1, step = 2, overflow = 'true' } = {}) {
  const list = Array.isArray(points) ? points : [];
  const order = list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (b.p.r || 0) - (a.p.r || 0) || a.i - b.i);

  /* Candidate offsets, nearest first; ties broken vertical-before-horizontal
     then up-before-down so the result is stable. */
  const cands = [];
  for (let dy = -maxDy; dy <= maxDy; dy += step) {
    for (let dx = -maxDx; dx <= maxDx; dx += step) cands.push([dx, dy]);
  }
  cands.sort(
    (a, b) =>
      a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]) ||
      Math.abs(a[0]) - Math.abs(b[0]) ||
      a[1] - b[1] ||
      a[0] - b[0],
  );

  /* Uniform grid of placed dots for neighbour lookups. */
  const maxR = Math.max(1, ...list.map((p) => p.r || 0));
  const cell = 2 * maxR + pad + Math.max(maxDx, maxDy);
  const grid = new Map();
  const key = (gx, gy) => `${gx}:${gy}`;
  const near = (x, y) => {
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    const out = [];
    for (let i = -1; i <= 1; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        const bucket = grid.get(key(gx + i, gy + j));
        if (bucket) out.push(...bucket);
      }
    }
    return out;
  };
  const put = (q) => {
    const k = key(Math.floor(q.px / cell), Math.floor(q.py / cell));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(q);
  };

  const placed = new Array(list.length);
  for (const { p, i } of order) {
    const r = p.r || 0;
    const neighbours = near(p.x, p.y);
    let best = null;
    let least = [0, 0];
    let leastDepth = Infinity;
    for (const [dx, dy] of cands) {
      const x = p.x + dx;
      const y = p.y + dy;
      let depth = 0;
      for (const q of neighbours) {
        const min = r + (q.r || 0) + pad;
        const d = min - Math.hypot(x - q.px, y - q.py);
        if (d > depth) depth = d;
      }
      if (depth <= 0) {
        best = [dx, dy];
        break;
      }
      if (depth < leastDepth) {
        leastDepth = depth;
        least = [dx, dy];
      }
    }
    /* Box full: by default keep the true position; with overflow 'least' take
       the spot that overlaps its neighbours least, so a crowded cluster
       spreads to the edge of its box instead of stacking in the middle. */
    if (!best) best = overflow === 'least' ? least : [0, 0];
    const q = { ...p, dx: best[0], dy: best[1], px: p.x + best[0], py: p.y + best[1] };
    placed[i] = q;
    put(q);
  }
  return placed;
}

export default dodge;
