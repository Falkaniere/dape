import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { MAX_SIDE_PX, processImage } from '@/server/use-cases/documents/process-image';

async function jpegWithGps(width = 40, height = 20): Promise<Buffer> {
  return sharp({ create: { width: width, height: height, channels: 3, background: '#c33' } })
    .withExif({ IFD0: { Copyright: 'Fulano', Make: 'Marca' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '23/1 32/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '46/1 38/1 0/1' } })
    .jpeg()
    .toBuffer();
}

describe('processImage', () => {
  it('the fixture has EXIF/GPS, and the output has no metadata at all', async () => {
    const input = await jpegWithGps();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const output = await processImage(input);
    const goal = await sharp(output).metadata();
    expect(goal.exif).toBeUndefined();
    expect(goal.icc).toBeUndefined();
    expect(goal.format).toBe('jpeg');
    expect(output.includes(Buffer.from('Fulano'))).toBe(false);
    expect(output.includes(Buffer.from('GPS'))).toBe(false);
  });

  it('applies the EXIF orientation before discarding it', async () => {
    const rotated = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#33c' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const goal = await sharp(await processImage(rotated)).metadata();
    expect([goal.width, goal.height]).toEqual([20, 40]);
  });

  it('shrinks huge images and does not enlarge small ones', async () => {
    const large = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    expect((await sharp(await processImage(large)).metadata()).width).toBe(MAX_SIDE_PX);
    expect((await sharp(await processImage(await jpegWithGps(40, 20))).metadata()).width).toBe(40);
  });

  it('PNG becomes JPEG; garbage is an error', async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).png().toBuffer();
    expect((await sharp(await processImage(png)).metadata()).format).toBe('jpeg');
    await expect(processImage(new TextEncoder().encode('não é imagem'))).rejects.toThrow();
  });
});
