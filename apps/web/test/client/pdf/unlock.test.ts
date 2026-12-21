import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { unlockPdf, passwordPdfNeeds } from '@/client/pdf/unlock';
import { loadPdfjs } from '@/client/pdf/unlock';

const folder = resolve(__dirname, '../../fixtures/synthetic');
const withPassword = new Uint8Array(readFileSync(resolve(folder, 'invoice-with-password.pdf')));
const withoutPassword = new Uint8Array(readFileSync(resolve(folder, 'invoice-without-password.pdf')));

async function textAndPages(bytes: Uint8Array): Promise<{ pages: number; text: string }> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await task.promise; // no password: fails if it is still encrypted
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) text += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str ?? '').join(' ');
  const pages = doc.numPages;
  await task.destroy();
  return { pages, text };
}

describe('passwordPdfNeeds', () => {
  it('detecta o PDF criptografado e o PDF livre', async () => {
    expect(await passwordPdfNeeds(withPassword)).toBe(true);
    expect(await passwordPdfNeeds(withoutPassword)).toBe(false);
  });
});

describe('unlockPdf', () => {
  it('right password → PDF without encryption, same page count and extractable text', async () => {
    const original = await textAndPages(withoutPassword);
    const r = await unlockPdf(withPassword, 'senha-de-teste');
    expect(r.type).toBe('ok');
    if (r.type !== 'ok') return;
    expect(r.pages).toBe(original.pages);
    expect(await passwordPdfNeeds(r.bytes)).toBe(false);
    const after = await textAndPages(r.bytes);
    expect(after.pages).toBe(original.pages);
    expect(after.text).toContain('Total desta fatura');
    expect(after.text.replace(/\s+/g, ' ')).toContain(original.text.replace(/\s+/g, ' ').slice(0, 60));
  });

  it('wrong password → password_wrong (no PDF)', async () => {
    expect(await unlockPdf(withPassword, 'wrong')).toEqual({ type: 'password_wrong' });
  });

  it('senha vazia num PDF criptografado → senha_necessaria; lixo → erro', async () => {
    expect(await unlockPdf(withPassword, '')).toMatchObject({ type: expect.stringMatching(/password_(required|wrong)/) });
    expect(await unlockPdf(new TextEncoder().encode('isto não é um pdf'), 'x')).toEqual({ type: 'error' });
  });

  it('does not change the caller\'s original buffer', async () => {
    const copy = withPassword.slice();
    await unlockPdf(withPassword, 'senha-de-teste');
    expect(withPassword).toEqual(copy);
  });
});
