import sharp from 'sharp';

export const SIDE_MAX_PX = 2400;

/** Fixes the orientation from EXIF and re-encodes as JPEG: metadata (EXIF, GPS, ICC) does not survive. */
export async function processImage(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes, { failOn: 'error' })
    .rotate()
    .resize({ width: SIDE_MAX_PX, height: SIDE_MAX_PX, fit: 'inside', withoutEnlargement: true })
    .toFormat('jpeg', { quality: 85 })
    .toBuffer();
}
