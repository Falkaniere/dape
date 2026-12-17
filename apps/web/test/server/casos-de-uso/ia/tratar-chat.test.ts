import { describe, expect, it } from 'vitest';
import { tratarChat } from '@/server/casos-de-uso/ia/tratar-chat';
import type { DependenciasDoPortaoDoChat } from '@/server/casos-de-uso/ia/tratar-chat';

function montar(autenticado = true, permitir = true) {
  const chamadas: string[] = [];
  const dep = {
    verificador: {
      verificar: async () => {
        if (!autenticado) throw new Error('token inválido');
        return { sub: 'u1', role: 'authenticated' as const };
      },
    },
    limite: { permitir: async () => permitir },
    chat: {
      executor: { comTransacaoDoUsuario: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      uso: {
        relogio: { hoje: () => '2027-03-01', agora: () => new Date() },
        uso: { consentimentoVigente: async () => (chamadas.push('portao'), false) },
      },
      ids: () => 'id',
    },
  } as unknown as DependenciasDoPortaoDoChat;
  return { dep, chamadas };
}
const cred = { authorization: 'Bearer token-valido', cookies: {} };

describe('tratarChat', () => {
  it('sem sessão → 401 e nada acontece', async () => {
    const m = montar(false);
    expect((await tratarChat(m.dep, { corpo: { texto: 'oi' }, credenciais: cred })).status).toBe(401);
    expect(m.chamadas).toEqual([]);
  });

  it('corpo inválido (vazio, grande demais, campo extra como user_id) → 422', async () => {
    const m = montar();
    for (const corpo of [{ texto: '  ' }, { texto: 'a'.repeat(2001) }, { texto: 'oi', user_id: 'x' }, null]) {
      expect((await tratarChat(m.dep, { corpo, credenciais: cred })).status).toBe(422);
    }
    expect(m.chamadas).toEqual([]);
  });

  it('limite de mensagens por minuto estourado → 429, sem passar pelo portão da IA', async () => {
    const m = montar(true, false);
    const r = await tratarChat(m.dep, { corpo: { texto: 'oi' }, credenciais: cred });
    expect(r.status).toBe(429);
    expect(JSON.stringify(r.corpo)).toContain('10 mensagens por minuto');
    expect(m.chamadas).toEqual([]);
  });

  it('falha de IA continua 200, com o formulário manual (sem aceite → recusa do portão)', async () => {
    const m = montar();
    const r = await tratarChat(m.dep, { corpo: { texto: 'mercado 84,90' }, credenciais: cred });
    expect(r.status).toBe(200);
    expect(r.corpo).toMatchObject({ tipo: 'falha', motivo: 'sem_consentimento', formulario: { descricao: 'mercado 84,90' } });
  });
});
