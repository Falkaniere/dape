import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { desbloquearPdf, pdfPrecisaDeSenha } from '@/cliente/pdf/desbloquear';
import { carregarPdfjs } from '@/cliente/pdf/desbloquear';

const pasta = resolve(__dirname, '../../fixtures/sinteticos');
const comSenha = new Uint8Array(readFileSync(resolve(pasta, 'fatura-com-senha.pdf')));
const semSenha = new Uint8Array(readFileSync(resolve(pasta, 'fatura-sem-senha.pdf')));

async function textoEPaginas(bytes: Uint8Array): Promise<{ paginas: number; texto: string }> {
  const pdfjs = await carregarPdfjs();
  const tarefa = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await tarefa.promise; // sem senha: falha se ainda estiver criptografado
  let texto = '';
  for (let i = 1; i <= doc.numPages; i++) texto += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str ?? '').join(' ');
  const paginas = doc.numPages;
  await tarefa.destroy();
  return { paginas, texto };
}

describe('pdfPrecisaDeSenha', () => {
  it('detecta o PDF criptografado e o PDF livre', async () => {
    expect(await pdfPrecisaDeSenha(comSenha)).toBe(true);
    expect(await pdfPrecisaDeSenha(semSenha)).toBe(false);
  });
});

describe('desbloquearPdf', () => {
  it('senha certa → PDF sem criptografia, mesmo número de páginas e texto extraível', async () => {
    const original = await textoEPaginas(semSenha);
    const r = await desbloquearPdf(comSenha, 'senha-de-teste');
    expect(r.tipo).toBe('ok');
    if (r.tipo !== 'ok') return;
    expect(r.paginas).toBe(original.paginas);
    expect(await pdfPrecisaDeSenha(r.bytes)).toBe(false);
    const depois = await textoEPaginas(r.bytes);
    expect(depois.paginas).toBe(original.paginas);
    expect(depois.texto).toContain('Total desta fatura');
    expect(depois.texto.replace(/\s+/g, ' ')).toContain(original.texto.replace(/\s+/g, ' ').slice(0, 60));
  });

  it('senha errada → senha_errada (sem PDF)', async () => {
    expect(await desbloquearPdf(comSenha, 'errada')).toEqual({ tipo: 'senha_errada' });
  });

  it('senha vazia num PDF criptografado → senha_necessaria; lixo → erro', async () => {
    expect(await desbloquearPdf(comSenha, '')).toMatchObject({ tipo: expect.stringMatching(/senha_(necessaria|errada)/) });
    expect(await desbloquearPdf(new TextEncoder().encode('isto não é um pdf'), 'x')).toEqual({ tipo: 'erro' });
  });

  it('não altera o buffer original do chamador', async () => {
    const copia = comSenha.slice();
    await desbloquearPdf(comSenha, 'senha-de-teste');
    expect(comSenha).toEqual(copia);
  });
});
