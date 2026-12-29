/**
 * Find the value of one variable at which a calculation reaches a target (Phase VI, Dec 28 2026).
 *
 * The range is walked first, because a function that crosses the target twice has two answers and a
 * search from one end would hide the second. Each crossing is then closed in on by halving, which always
 * ends. Where the calculation has no result the walk steps over it and never joins its two sides.
 *
 *   solved    one value in the range
 *   several   more than one: all are returned and none is preferred
 *   none      the target is not reached anywhere in the range; `reach` says how close it gets
 *   invalid   the calculation has no result anywhere in the range
 *
 * Pure.
 */
export function solveFor(f, target, { lo, hi, steps = 240, tolerance = 1e-7, maxIterations = 80 }) {
  const at = (x) => {
    let y = null;
    try {
      y = f(x);
    } catch {
      y = null;
    }
    return Number.isFinite(y) ? y - target : null;
  };
  if (!(hi > lo) || !Number.isFinite(target)) return { state: 'invalid', roots: [], reach: null };
  const roots = [];
  let min = null;
  let max = null;
  let prev = null;
  const push = (x) => {
    if (!roots.some((r) => Math.abs(r - x) < (hi - lo) / steps / 2)) roots.push(x);
  };
  for (let i = 0; i <= steps; i += 1) {
    const x = lo + ((hi - lo) * i) / steps;
    const y = at(x);
    if (y != null) {
      if (min == null || y < min.y) min = { x, y };
      if (max == null || y > max.y) max = { x, y };
      if (y === 0) push(x);
      else if (prev && prev.y !== 0 && Math.sign(prev.y) !== Math.sign(y)) {
        let a = prev;
        let b = { x, y };
        let good = true;
        for (let k = 0; k < maxIterations && b.x - a.x > tolerance * (hi - lo); k += 1) {
          const m = (a.x + b.x) / 2;
          const ym = at(m);
          if (ym == null) {
            good = false;
            break;
          }
          if (Math.sign(ym) === Math.sign(a.y)) a = { x: m, y: ym };
          else b = { x: m, y: ym };
        }
        const root = (a.x + b.x) / 2;
        const left = at(root);
        /* A jump over the target is not a solution. */
        if (good && left != null && Math.abs(left) <= Math.max(1e-6, Math.abs(prev.y - y) * 0.01))
          push(root);
      }
    }
    prev = y == null ? null : { x, y };
  }
  if (min == null) return { state: 'invalid', roots: [], reach: null };
  const reach = { min: { x: min.x, y: min.y + target }, max: { x: max.x, y: max.y + target } };
  return {
    state: roots.length === 1 ? 'solved' : roots.length ? 'several' : 'none',
    roots,
    reach,
    range: { lo, hi },
  };
}
