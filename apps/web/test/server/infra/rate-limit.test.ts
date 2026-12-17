import { describe, expect, it } from 'vitest';
import { JanelaDeslizante, criarLimiteDeMensagens, MENSAGENS_POR_MINUTO } from '@/server/infra/rate-limit';
import type { Tx } from '@/server/portas/executor-transacional';

const claims = (sub: string) => ({ sub, role: 'authenticated' as const });

describe('JanelaDeslizante', () => {
  it('aceita 10 e barra a 11ª dentro de um minuto; libera quando a janela passa', () => {
    const j = new JanelaDeslizante(10);
    for (let i = 0; i < 10; i++) expect(j.tentar('u1', i * 1000)).toBe(true);
    expect(j.tentar('u1', 10_000)).toBe(false);
    expect(j.tentar('u1', 59_999)).toBe(false);
    expect(j.tentar('u1', 60_000)).toBe(true); // a mais antiga (t=0) saiu da janela
  });

  it('tentativas barradas não ocupam lugar; usuários são independentes', () => {
    const j = new JanelaDeslizante(1);
    expect(j.tentar('a', 0)).toBe(true);
    expect(j.tentar('a', 1)).toBe(false);
    expect(j.tentar('a', 2)).toBe(false);
    expect(j.tentar('b', 3)).toBe(true);
    expect(j.tentar('a', 60_000)).toBe(true);
  });
});

describe('criarLimiteDeMensagens', () => {
  const montar = (noBanco: number) => {
    let agora = 0;
    const limite = criarLimiteDeMensagens({
      executor: { comTransacaoDoUsuario: async (_c, fn) => fn({} as Tx) },
      uso: { usosNoUltimoMinuto: async () => noBanco },
      agoraMs: () => agora,
    });
    return { limite, avancar: (ms: number) => void (agora += ms) };
  };

  it('bloqueia a 11ª mensagem num minuto (janela em memória)', async () => {
    const { limite, avancar } = montar(0);
    for (let i = 0; i < MENSAGENS_POR_MINUTO; i++) {
      expect(await limite.permitir(claims('u1'))).toBe(true);
      avancar(100);
    }
    expect(await limite.permitir(claims('u1'))).toBe(false);
    expect(await limite.permitir(claims('u2'))).toBe(true);
  });

  it('vale entre instâncias: 10 chamadas já registradas em uso_ia no último minuto bloqueiam', async () => {
    expect(await montar(10).limite.permitir(claims('u1'))).toBe(false);
    expect(await montar(9).limite.permitir(claims('u1'))).toBe(true);
  });
});
