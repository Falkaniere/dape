import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { LADO_MAXIMO_PX, processarImagem } from '@/server/casos-de-uso/documentos/processar-imagem';

async function jpegComGps(largura = 40, altura = 20): Promise<Buffer> {
  return sharp({ create: { width: largura, height: altura, channels: 3, background: '#c33' } })
    .withExif({ IFD0: { Copyright: 'Fulano', Make: 'Marca' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '23/1 32/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '46/1 38/1 0/1' } })
    .jpeg()
    .toBuffer();
}

describe('processarImagem', () => {
  it('a fixture tem EXIF/GPS, e a saída não tem nenhum metadado', async () => {
    const entrada = await jpegComGps();
    expect((await sharp(entrada).metadata()).exif).toBeDefined();
    const saida = await processarImagem(entrada);
    const meta = await sharp(saida).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.format).toBe('jpeg');
    expect(saida.includes(Buffer.from('Fulano'))).toBe(false);
    expect(saida.includes(Buffer.from('GPS'))).toBe(false);
  });

  it('aplica a orientação do EXIF antes de descartá-lo', async () => {
    const girada = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#33c' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const meta = await sharp(await processarImagem(girada)).metadata();
    expect([meta.width, meta.height]).toEqual([20, 40]);
  });

  it('reduz imagens enormes e não amplia as pequenas', async () => {
    const grande = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    expect((await sharp(await processarImagem(grande)).metadata()).width).toBe(LADO_MAXIMO_PX);
    expect((await sharp(await processarImagem(await jpegComGps(40, 20))).metadata()).width).toBe(40);
  });

  it('PNG vira JPEG; lixo é erro', async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).png().toBuffer();
    expect((await sharp(await processarImagem(png)).metadata()).format).toBe('jpeg');
    await expect(processarImagem(new TextEncoder().encode('não é imagem'))).rejects.toThrow();
  });
});
