import { describe, expect, it } from 'vitest';
import { tratarUpload } from '@/server/casos-de-uso/documentos/tratar-upload';
import type { DependenciasDoPortaoDeUpload } from '@/server/casos-de-uso/documentos/tratar-upload';

const pdf = new TextEncoder().encode('%PDF-1.4\nx');
const cred = { authorization: 'Bearer jwt-do-usuario', cookies: {} };

function montar(autenticado = true) {
  const guardados: string[] = [];
  const dep = {
    verificador: { verificar: async () => { if (!autenticado) throw new Error('x'); return { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    upload: {
      executor: { comTransacaoDoUsuario: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      documentos: { obter: async () => null, marcarProcessado: async () => undefined, buscarPorHash: async () => null, inserir: async () => true },
      armazenamento: { enviar: async (token: string) => void guardados.push(token), baixar: async () => new Uint8Array() },
      relogio: { hoje: () => '2027-03-01', agora: () => new Date('2027-03-01T00:00:00Z') },
      ids: () => 'doc-1',
    },
  } as unknown as DependenciasDoPortaoDeUpload;
  return { dep, guardados };
}

describe('tratarUpload', () => {
  it('sem sessão → 401', async () => {
    expect((await tratarUpload(montar(false).dep, { bytes: pdf, credenciais: cred })).status).toBe(401);
  });

  it('PDF válido → 201 e o token do usuário (nunca outra chave) vai para o storage', async () => {
    const m = montar();
    const r = await tratarUpload(m.dep, { bytes: pdf, credenciais: cred });
    expect(r).toEqual({ status: 201, corpo: { documento_id: 'doc-1', origem: 'pdf' } });
    expect(m.guardados).toEqual(['jwt-do-usuario']);
  });

  it('tipo inválido → 422; grande demais → 413', async () => {
    const m = montar();
    expect((await tratarUpload(m.dep, { bytes: new Uint8Array([0x4d, 0x5a]), credenciais: cred })).status).toBe(422);
    const grande = new Uint8Array(20 * 1024 * 1024 + 1);
    grande.set(pdf);
    expect((await tratarUpload(m.dep, { bytes: grande, credenciais: cred })).status).toBe(413);
  });
});
