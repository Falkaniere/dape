import { describe, expect, it, vi } from 'vitest';
import { dataCivil } from '@dape/core';
import { acertarUso, comControleDeUso, reservarUso, verificarConsentimento, VERSAO_DO_TERMO } from '@/server/casos-de-uso/ia/controle-de-uso';
import type { DependenciasDeUso } from '@/server/casos-de-uso/ia/controle-de-uso';
import type { Tx } from '@/server/portas/executor-transacional';

const TX = {} as Tx;
const detalhe = { rota: 'chat', modelo: 'claude-haiku-5-5', tokensEntrada: 1000, tokensSaida: 400, tokensCacheEscrita: 0, tokensCacheLeitura: 2000 };

function montar(sobre: { consentimento?: boolean; reserva?: boolean } = {}) {
  const chamadas: unknown[][] = [];
  const dep: DependenciasDeUso = {
    relogio: { hoje: () => dataCivil('2027-03-17'), agora: () => new Date() },
    uso: {
      consentimentoVigente: async (_t, v) => (chamadas.push(['consentimento', v]), sobre.consentimento ?? true),
      aceitarConsentimento: async () => undefined, revogarConsentimento: async () => undefined,
      reservar: async (_t, mes, custo) => (chamadas.push(['reservar', mes, custo]), sobre.reserva ?? true),
      acertar: async (_t, mes, r, real, uso) => void chamadas.push(['acertar', mes, r, real, uso.modelo]),
    },
  };
  return { dep, chamadas };
}

describe('controle de uso da IA', () => {
  it('consulta o termo na versão atual', async () => {
    const m = montar();
    expect(await verificarConsentimento(m.dep, TX)).toBe(true);
    expect(m.chamadas[0]).toEqual(['consentimento', VERSAO_DO_TERMO]);
  });

  it('sem consentimento: recusa, não reserva e a IA NÃO é chamada', async () => {
    const m = montar({ consentimento: false });
    const chamar = vi.fn();
    const r = await comControleDeUso(m.dep, TX, 500, chamar, detalhe);
    expect(r).toEqual({ ok: false, motivo: 'sem_consentimento' });
    expect(chamar).not.toHaveBeenCalled();
    expect(m.chamadas.some((c) => c[0] === 'reservar')).toBe(false);
  });

  it('limite estourado: recusa em código e zero chamadas à IA', async () => {
    const m = montar({ reserva: false });
    const chamar = vi.fn();
    expect(await comControleDeUso(m.dep, TX, 500, chamar, detalhe)).toEqual({ ok: false, motivo: 'limite_do_mes' });
    expect(chamar).not.toHaveBeenCalled();
  });

  it('o mês da reserva é o primeiro dia do mês de hoje', async () => {
    const m = montar();
    await reservarUso(m.dep, TX, 800);
    expect(m.chamadas).toContainEqual(['reservar', '2027-03-01', 800]);
  });

  it('o acerto grava o custo real e libera a diferença da reserva', async () => {
    const m = montar();
    const r = await comControleDeUso(m.dep, TX, 800, async () => ({ valor: 'resposta', custoRealMicrousd: 320, detalhe }), detalhe);
    expect(r).toEqual({ ok: true, valor: 'resposta' });
    expect(m.chamadas).toContainEqual(['acertar', '2027-03-01', 800, 320, 'claude-haiku-5-5']);
  });

  it('se a chamada falha, a reserva inteira é liberada (custo real 0) e o erro sobe', async () => {
    const m = montar();
    await expect(comControleDeUso(m.dep, TX, 800, async () => { throw new Error('timeout'); }, detalhe)).rejects.toThrow('timeout');
    expect(m.chamadas).toContainEqual(['acertar', '2027-03-01', 800, 0, 'claude-haiku-5-5']);
  });

  it('acertarUso repassa os valores', async () => {
    const m = montar();
    await acertarUso(m.dep, TX, 100, 40, detalhe);
    expect(m.chamadas).toContainEqual(['acertar', '2027-03-01', 100, 40, 'claude-haiku-5-5']);
  });
});
