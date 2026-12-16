/**
 * Readable text ink from a chart hue (Dec 15 2026).
 *
 * Ezana Echo is white for every reader. Many Echo figures colour their labels with the
 * same hue they use for bars, lines and swatches (a board's purple, a sector's sand or
 * teal). Those hues were picked to sit on the old black page; as text on white most of
 * them fall below WCAG AA. echoInk() keeps the hue but mixes it toward black, which
 * brings every palette hue in use to at least 4.5:1 on Echo's white and pale-tint
 * surfaces. Use it for text only; fills, strokes and swatches keep the original hue.
 */
export function echoInk(color, depth = 55) {
  if (!color) return undefined;
  return `color-mix(in srgb, ${color} ${depth}%, black)`;
}
