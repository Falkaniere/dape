import sharp from 'sharp';

export const LADO_MAXIMO_PX = 2400;

/** Corrige a orientação pelo EXIF e re-codifica em JPEG: metadados (EXIF, GPS, ICC) não sobrevivem. */
export async function processarImagem(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes, { failOn: 'error' })
    .rotate()
    .resize({ width: LADO_MAXIMO_PX, height: LADO_MAXIMO_PX, fit: 'inside', withoutEnlargement: true })
    .toFormat('jpeg', { quality: 85 })
    .toBuffer();
}
