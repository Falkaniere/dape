export const IMAGE_BYTES_LIMIT = 10 * 1024 * 1024;
export const PDF_BYTES_LIMIT = 20 * 1024 * 1024;

export type FileType = { type: 'image'; mime: 'image/jpeg' | 'image/png' | 'image/webp' } | { type: 'pdf'; mime: 'application/pdf' };

const starts = (b: Uint8Array, signature: readonly number[], offset = 0): boolean => signature.every((v, i) => b[offset + i] === v);

/** The type comes from the first bytes (magic bytes), never from the name or the reported Content-Type. */
export function detectType(bytes: Uint8Array): FileType | null {
  if (starts(bytes, [0xff, 0xd8, 0xff])) return { type: 'image', mime: 'image/jpeg' };
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { type: 'image', mime: 'image/png' };
  if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return { type: 'image', mime: 'image/webp' };
  if (starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { type: 'pdf', mime: 'application/pdf' };
  return null;
}
