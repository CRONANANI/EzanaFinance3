/**
 * Some issuers (Nike, for one) supply their logo in white on a transparent ground, which cannot be
 * seen on a white page. Given raw RGBA pixels, says whether that is what a picture is, so the
 * logo route can set it on a dark plate.
 */
export function isWhiteMark(rgba) {
  let clear = 0;
  let solid = 0;
  let white = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 32) clear += 1;
    else if (rgba[i + 3] > 128) {
      solid += 1;
      if (Math.min(rgba[i], rgba[i + 1], rgba[i + 2]) > 225) white += 1;
    }
  }
  const total = rgba.length / 4;
  return total > 0 && solid > 0 && clear / total > 0.15 && white / solid > 0.95;
}

/** Symbols whose white logo is known, for lists that load logos straight from the source. */
const KNOWN_WHITE = new Set(['NKE']);
export const needsPlate = (ticker) => KNOWN_WHITE.has(String(ticker || '').toUpperCase());
export const platedLogoUrl = (ticker) =>
  `/api/fmp/logo?symbol=${encodeURIComponent(String(ticker || '').toUpperCase())}`;
