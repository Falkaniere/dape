import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { civilDate } from '@dape/core';
import { startUpload } from '@/server/use-cases/documents/start-upload';
import type { NewDocument } from '@/server/ports/documents-repository';
import type { Tx } from '@/server/ports/db-transaction-executor';

const CLAIMS = { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const };
const pdf = new TextEncoder().encode('%PDF-1.4\nconteudo da fatura');

function build() {
  const stored: { token: string; path: string; bytes: Uint8Array; mime: string }[] = [];
  const lines: NewDocument[] = [];
  let n = 0;
  const dep = {
    batches: { reopenableId: async (): Promise<string | null> => null, recordedId: async (): Promise<string | null> => null },
    executor: { withUserDbTransaction: async <T>(_c: unknown, fn: (tx: Tx) => Promise<T>) => fn({} as Tx) },
    documents: {
      get: async () => null,
      markProcessed: async () => undefined,
      findByHash: async (_tx: Tx, sha: string) => (lines.find((l) => l.sha256 === sha) ? { id: lines.find((l) => l.sha256 === sha)!.id, status: 'processed' } : null),
      insert: async (_tx: Tx, d: NewDocument) => (lines.some((l) => l.sha256 === d.sha256) ? false : (lines.push(d), true)),
    },
    storage: { send: async (token: string, path: string, bytes: Uint8Array, mime: string) => void stored.push({ token, path, bytes, mime }), download: async () => new Uint8Array() },
    clock: { today: () => civilDate('2027-03-01'), now: () => new Date('2027-03-01T12:00:00Z') },
    ids: () => `doc-${++n}`,
  };
  return { dep, stored, lines };
}

describe('startUpload', () => {
  it('valid PDF: stores at {user_id}/{document_id} with the user\'s token and records the sha256 and the 7-day deadline', async () => {
    const m = build();
    const r = await startUpload(m.dep, CLAIMS, 'jwt', pdf);
    expect(r).toEqual({ type: 'uploaded', documentId: 'doc-1', source: 'pdf' });
    expect(m.stored[0]).toMatchObject({ token: 'jwt', path: `${CLAIMS.sub}/doc-1`, mime: 'application/pdf' });
    expect(m.lines[0]).toMatchObject({ sha256: createHash('sha256').update(pdf).digest('hex'), bytes: pdf.length, deleteAt: new Date('2027-03-08T12:00:00Z') });
  });

  it('the same file twice: refuses before storing or calling anything', async () => {
    const m = build();
    await startUpload(m.dep, CLAIMS, 'jwt', pdf);
    const r = await startUpload(m.dep, CLAIMS, 'jwt', pdf);
    expect(r).toEqual({ type: 'duplicate', documentId: 'doc-1', batchId: null, recordedBatchId: null });
    expect(m.stored).toHaveLength(1);
  });

  it('the same file again, never read: lets the reading be tried again without storing it twice', async () => {
    const m = build();
    await startUpload(m.dep, CLAIMS, 'jwt', pdf);
    m.dep.documents.findByHash = async () => ({ id: 'doc-1', status: 'uploaded' });
    expect(await startUpload(m.dep, CLAIMS, 'jwt', pdf)).toEqual({ type: 'uploaded', documentId: 'doc-1', source: 'pdf' });
    expect(m.stored).toHaveLength(1);
  });

  it('the same file whose review can be reopened: says which batch', async () => {
    const m = build();
    await startUpload(m.dep, CLAIMS, 'jwt', pdf);
    m.dep.batches.reopenableId = async () => 'batch-1';
    expect(await startUpload(m.dep, CLAIMS, 'jwt', pdf)).toEqual({ type: 'duplicate', documentId: 'doc-1', batchId: 'batch-1', recordedBatchId: null });
    expect(m.stored).toHaveLength(1);
  });

  it('race: if another upload wins the unique, returns the winner as a duplicate', async () => {
    const m = build();
    m.dep.documents.insert = async () => false;
    m.dep.documents.findByHash = (() => {
      let first = true;
      return async () => (first ? ((first = false), null) : { id: 'doc-vencedor', status: 'uploaded' });
    })();
    expect(await startUpload(m.dep, CLAIMS, 'jwt', pdf)).toEqual({ type: 'duplicate', documentId: 'doc-vencedor', batchId: null, recordedBatchId: null });
  });

  it('an executable named .pdf is refused by its bytes', async () => {
    const m = build();
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]);
    expect(await startUpload(m.dep, CLAIMS, 'jwt', exe)).toEqual({ type: 'refused', reason: 'type_not_allowed' });
    expect(m.stored).toHaveLength(0);
  });

  it('respects the limits: 10 MB for images and 20 MB for PDFs; empty is refused', async () => {
    const m = build();
    const largePdf = new Uint8Array(20 * 1024 * 1024 + 1);
    largePdf.set(pdf);
    expect(await startUpload(m.dep, CLAIMS, 'jwt', largePdf)).toEqual({ type: 'refused', reason: 'too_large' });
    const largeJpeg = new Uint8Array(10 * 1024 * 1024 + 1);
    largeJpeg.set([0xff, 0xd8, 0xff]);
    expect(await startUpload(m.dep, CLAIMS, 'jwt', largeJpeg)).toEqual({ type: 'refused', reason: 'too_large' });
    expect(await startUpload(m.dep, CLAIMS, 'jwt', new Uint8Array(0))).toEqual({ type: 'refused', reason: 'empty' });
  });

  it('a spreadsheet is stored as it came; the old Excel format is refused with its own reason', async () => {
    const m = build();
    expect(await startUpload(m.dep, CLAIMS, 'jwt', new TextEncoder().encode('Data;Valor\n01/01/2027;1,00'))).toMatchObject({ type: 'uploaded', source: 'spreadsheet' });
    expect(m.stored[0]?.mime).toBe('text/csv');
    expect(await startUpload(m.dep, CLAIMS, 'jwt', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).toEqual({ type: 'refused', reason: 'old_spreadsheet' });
  });

  it('photo: stores the re-encoded version (without EXIF) and records the output size', async () => {
    const m = build();
    const photo = await sharp({ create: { width: 30, height: 30, channels: 3, background: '#0a0' } }).withExif({ IFD0: { Copyright: 'Segredo' } }).jpeg().toBuffer();
    const r = await startUpload(m.dep, CLAIMS, 'jwt', photo);
    expect(r).toMatchObject({ type: 'uploaded', source: 'photo' });
    const stored = m.stored[0]!;
    expect((await sharp(stored.bytes).metadata()).exif).toBeUndefined();
    expect(m.lines[0]?.bytes).toBe(stored.bytes.length);
    expect(m.lines[0]?.sha256).toBe(createHash('sha256').update(photo).digest('hex'));
  });

  it('a corrupted image with a JPEG header is refused without storing', async () => {
    const m = build();
    const broken = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    expect(await startUpload(m.dep, CLAIMS, 'jwt', broken)).toEqual({ type: 'refused', reason: 'unreadable_image' });
    expect(m.stored).toHaveLength(0);
  });
});
