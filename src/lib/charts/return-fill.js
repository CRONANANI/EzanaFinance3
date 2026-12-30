/**
 * The one colour scale for return treemaps (US Equities heat map, Home's Top performers):
 * Ezana green up, red down, stronger for a bigger move, over the page's own ground.
 * `full` is the move, in percent, at which the colour reaches full strength.
 */
export const RETURN_UP = 'var(--brand-ezana-green)';
export const RETURN_DOWN = 'var(--negative)';

export function returnStrength(pct, full = 40) {
  return Math.round(Math.min(Math.abs(pct) / full, 1) * 62 + 14);
}

export function returnTileFill(pct, full = 40) {
  const hue = pct >= 0 ? RETURN_UP : RETURN_DOWN;
  return `color-mix(in srgb, ${hue} ${returnStrength(pct, full)}%, var(--surface-card, var(--bg-primary)))`;
}
