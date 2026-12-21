import sharp from 'sharp';

export const MAX_SIDE_PX = 2400;

/** Fixes orientation from EXIF and re-encodes as JPEG: metadata (EXIF, GPS, ICC) does not survive. */
export async function processImage(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes, { failOn: 'error' })
    .rotate()
    .resize({ width: MAX_SIDE_PX, height: MAX_SIDE_PX, fit: 'inside', withoutEnlargement: true })
    .toFormat('jpeg', { quality: 85 })
    .toBuffer();
}
