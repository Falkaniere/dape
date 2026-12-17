import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { dataCivil } from '@dape/core';
import { iniciarUpload } from '@/server/casos-de-uso/documentos/iniciar-upload';
import type { NovoDocumento } from '@/server/portas/repositorio-documentos';
import type { Tx } from '@/server/portas/executor-transacional';

const CLAIMS = { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const };
const pdf = new TextEncoder().encode('%PDF-1.4\nconteudo da fatura');

function montar() {
  const guardados: { token: string; caminho: string; bytes: Uint8Array; mime: string }[] = [];
  const linhas: NovoDocumento[] = [];
  let n = 0;
  const dep = {
    executor: { comTransacaoDoUsuario: async <T>(_c: unknown, fn: (tx: Tx) => Promise<T>) => fn({} as Tx) },
    documentos: {
      obter: async () => null,
      marcarProcessado: async () => undefined,
      buscarPorHash: async (_tx: Tx, sha: string) => (linhas.find((l) => l.sha256 === sha) ? { id: linhas.find((l) => l.sha256 === sha)!.id } : null),
      inserir: async (_tx: Tx, d: NovoDocumento) => (linhas.some((l) => l.sha256 === d.sha256) ? false : (linhas.push(d), true)),
    },
    armazenamento: { enviar: async (token: string, caminho: string, bytes: Uint8Array, mime: string) => void guardados.push({ token, caminho, bytes, mime }), baixar: async () => new Uint8Array() },
    relogio: { hoje: () => dataCivil('2027-03-01'), agora: () => new Date('2027-03-01T12:00:00Z') },
    ids: () => `doc-${++n}`,
  };
  return { dep, guardados, linhas };
}

describe('iniciarUpload', () => {
  it('PDF válido: guarda em {user_id}/{documento_id} com o token do usuário e registra com o sha256 e o prazo de 7 dias', async () => {
    const m = montar();
    const r = await iniciarUpload(m.dep, CLAIMS, 'jwt', pdf);
    expect(r).toEqual({ tipo: 'enviado', documentoId: 'doc-1', origem: 'pdf' });
    expect(m.guardados[0]).toMatchObject({ token: 'jwt', caminho: `${CLAIMS.sub}/doc-1`, mime: 'application/pdf' });
    expect(m.linhas[0]).toMatchObject({ sha256: createHash('sha256').update(pdf).digest('hex'), bytes: pdf.length, apagarEm: new Date('2027-03-08T12:00:00Z') });
  });

  it('o mesmo arquivo duas vezes: recusa antes de guardar ou chamar qualquer coisa', async () => {
    const m = montar();
    await iniciarUpload(m.dep, CLAIMS, 'jwt', pdf);
    const r = await iniciarUpload(m.dep, CLAIMS, 'jwt', pdf);
    expect(r).toEqual({ tipo: 'duplicado', documentoId: 'doc-1' });
    expect(m.guardados).toHaveLength(1);
  });

  it('corrida: se outro envio ganhar o unique, devolve o vencedor como duplicado', async () => {
    const m = montar();
    m.dep.documentos.inserir = async () => false;
    m.dep.documentos.buscarPorHash = (() => {
      let primeira = true;
      return async () => (primeira ? ((primeira = false), null) : { id: 'doc-vencedor' });
    })();
    expect(await iniciarUpload(m.dep, CLAIMS, 'jwt', pdf)).toEqual({ tipo: 'duplicado', documentoId: 'doc-vencedor' });
  });

  it('um executável com nome .pdf é recusado pelos bytes', async () => {
    const m = montar();
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]);
    expect(await iniciarUpload(m.dep, CLAIMS, 'jwt', exe)).toEqual({ tipo: 'recusado', motivo: 'tipo_nao_permitido' });
    expect(m.guardados).toHaveLength(0);
  });

  it('respeita os limites: 10 MB para imagem e 20 MB para PDF; vazio é recusado', async () => {
    const m = montar();
    const grandePdf = new Uint8Array(20 * 1024 * 1024 + 1);
    grandePdf.set(pdf);
    expect(await iniciarUpload(m.dep, CLAIMS, 'jwt', grandePdf)).toEqual({ tipo: 'recusado', motivo: 'grande_demais' });
    const grandeJpeg = new Uint8Array(10 * 1024 * 1024 + 1);
    grandeJpeg.set([0xff, 0xd8, 0xff]);
    expect(await iniciarUpload(m.dep, CLAIMS, 'jwt', grandeJpeg)).toEqual({ tipo: 'recusado', motivo: 'grande_demais' });
    expect(await iniciarUpload(m.dep, CLAIMS, 'jwt', new Uint8Array(0))).toEqual({ tipo: 'recusado', motivo: 'vazio' });
  });

  it('foto: guarda a versão re-codificada (sem EXIF) e registra o tamanho da saída', async () => {
    const m = montar();
    const foto = await sharp({ create: { width: 30, height: 30, channels: 3, background: '#0a0' } }).withExif({ IFD0: { Copyright: 'Segredo' } }).jpeg().toBuffer();
    const r = await iniciarUpload(m.dep, CLAIMS, 'jwt', foto);
    expect(r).toMatchObject({ tipo: 'enviado', origem: 'foto' });
    const guardado = m.guardados[0]!;
    expect((await sharp(guardado.bytes).metadata()).exif).toBeUndefined();
    expect(m.linhas[0]?.bytes).toBe(guardado.bytes.length);
    expect(m.linhas[0]?.sha256).toBe(createHash('sha256').update(foto).digest('hex'));
  });

  it('imagem corrompida com cabeçalho de JPEG é recusada sem guardar', async () => {
    const m = montar();
    const quebrada = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    expect(await iniciarUpload(m.dep, CLAIMS, 'jwt', quebrada)).toEqual({ tipo: 'recusado', motivo: 'imagem_ilegivel' });
    expect(m.guardados).toHaveLength(0);
  });
});
