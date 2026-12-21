import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { unlockPdf, pdfNeedsPassword } from '@/client/pdf/unlock';
import { loadPdfjs } from '@/client/pdf/unlock';

const folder = resolve(__dirname, '../../fixtures/synthetic');
const withPassword = new Uint8Array(readFileSync(resolve(folder, 'statement-with-password.pdf')));
const withoutPassword = new Uint8Array(readFileSync(resolve(folder, 'statement-without-password.pdf')));

async function textAndPages(bytes: Uint8Array): Promise<{ pages: number; text: string }> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await task.promise; // without a password: fails if it is still encrypted
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) text += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str ?? '').join(' ');
  const pages = doc.numPages;
  await task.destroy();
  return { pages, text };
}

describe('pdfNeedsPassword', () => {
  it('detecta o PDF criptografado e o PDF livre', async () => {
    expect(await pdfNeedsPassword(withPassword)).toBe(true);
    expect(await pdfNeedsPassword(withoutPassword)).toBe(false);
  });
});

describe('unlockPdf', () => {
  it('right password → PDF without encryption, same page count and extractable text', async () => {
    const original = await textAndPages(withoutPassword);
    const r = await unlockPdf(withPassword, 'senha-de-teste');
    expect(r.type).toBe('ok');
    if (r.type !== 'ok') return;
    expect(r.pages).toBe(original.pages);
    expect(await pdfNeedsPassword(r.bytes)).toBe(false);
    const after = await textAndPages(r.bytes);
    expect(after.pages).toBe(original.pages);
    expect(after.text).toContain('Total desta fatura');
    expect(after.text.replace(/\s+/g, ' ')).toContain(original.text.replace(/\s+/g, ' ').slice(0, 60));
  });

  it('wrong password → wrong_password (no PDF)', async () => {
    expect(await unlockPdf(withPassword, 'errada')).toEqual({ type: 'wrong_password' });
  });

  it('senha vazia num PDF criptografado → senha_necessaria; lixo → erro', async () => {
    expect(await unlockPdf(withPassword, '')).toMatchObject({ type: expect.stringMatching(/(password_required|wrong_password)/) });
    expect(await unlockPdf(new TextEncoder().encode('isto não é um pdf'), 'x')).toEqual({ type: 'error' });
  });

  it('does not change the caller\'s original buffer', async () => {
    const copy = withPassword.slice();
    await unlockPdf(withPassword, 'senha-de-teste');
    expect(withPassword).toEqual(copy);
  });
});
