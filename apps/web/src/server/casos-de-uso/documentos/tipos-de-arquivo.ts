export const LIMITE_DE_IMAGEM_BYTES = 10 * 1024 * 1024;
export const LIMITE_DE_PDF_BYTES = 20 * 1024 * 1024;

export type TipoDeArquivo = { tipo: 'imagem'; mime: 'image/jpeg' | 'image/png' | 'image/webp' } | { tipo: 'pdf'; mime: 'application/pdf' };

const comeca = (b: Uint8Array, assinatura: readonly number[], deslocamento = 0): boolean => assinatura.every((v, i) => b[deslocamento + i] === v);

/** O tipo vem dos primeiros bytes (magic bytes), nunca do nome nem do Content-Type informado. */
export function detectarTipo(bytes: Uint8Array): TipoDeArquivo | null {
  if (comeca(bytes, [0xff, 0xd8, 0xff])) return { tipo: 'imagem', mime: 'image/jpeg' };
  if (comeca(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { tipo: 'imagem', mime: 'image/png' };
  if (comeca(bytes, [0x52, 0x49, 0x46, 0x46]) && comeca(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return { tipo: 'imagem', mime: 'image/webp' };
  if (comeca(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { tipo: 'pdf', mime: 'application/pdf' };
  return null;
}
