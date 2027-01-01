/** Turns an uploaded picture into a competition banner. Server only. */
export const BANNER_MAX_BYTES = 4 * 1024 * 1024;
export const BANNER = Object.freeze({ width: 1600, height: 560, minWidth: 800, minHeight: 280 });

export async function toBanner(input) {
  const { default: sharp } = await import('sharp');
  try {
    const img = sharp(input, { limitInputPixels: 50_000_000, failOn: 'error', animated: false });
    const meta = await img.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format))
      return { error: 'Use a JPG, PNG or WebP picture.' };
    if (meta.width < BANNER.minWidth || meta.height < BANNER.minHeight)
      return {
        error: `Choose a larger picture: at least ${BANNER.minWidth} by ${BANNER.minHeight} pixels.`,
      };
    const data = await img
      .rotate()
      .resize(BANNER.width, BANNER.height, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82 })
      .toBuffer();
    return { data };
  } catch {
    return { error: 'This file could not be read as a picture.' };
  }
}
