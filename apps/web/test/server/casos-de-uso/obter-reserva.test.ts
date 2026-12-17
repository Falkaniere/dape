import { describe, expect, it } from 'vitest';
import { centavos, dataCivil } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { obterReserva, TEXTO_DE_NAO_RECOMENDACAO } from '@/server/casos-de-uso/obter-reserva';

const hoje = dataCivil('2027-01-05');
const base = (): Snapshot => ({
  contas: [{ id: 'cc', nome: 'Conta corrente', tipo: 'corrente', entraNoCaixa: true, entraNaPosicao: true }],
  saldosInformados: [{ contaId: 'cc', dividaId: null, data: dataCivil('2027-01-01'), valor: centavos(191800) }],
  cartoes: [], faturas: [], lancamentos: [], parcelas: [], aReceber: [], dividas: [], rendas: [],
  compromissos: [
    { id: 'a', descricao: 'Aluguel', valor: centavos(140000), recorrencia: 'mensal', diaVencimento: 5, mesVencimento: null, inicio: dataCivil('2026-01-01'), fim: null },
    { id: 'l', descricao: 'Luz', valor: centavos(31000), recorrencia: 'mensal', diaVencimento: 18, mesVencimento: null, inicio: dataCivil('2026-01-01'), fim: null },
    { id: 'ipva', descricao: 'IPVA', valor: centavos(60000), recorrencia: 'anual', diaVencimento: 20, mesVencimento: 3, inicio: dataCivil('2026-01-01'), fim: null },
  ],
});
const comReserva = (valor: number): Snapshot => {
  const s = base();
  s.contas.push({ id: 'res', nome: 'Reserva', tipo: 'reserva', entraNoCaixa: false, entraNaPosicao: true });
  s.saldosInformados.push({ contaId: 'res', dividaId: null, data: dataCivil('2027-01-02'), valor: centavos(valor) });
  return s;
};

describe('obterReserva', () => {
  it('informar 100000 de reserva aumenta a posição em 100000 e não muda o caixa', () => {
    const sem = obterReserva(base(), hoje);
    const com = obterReserva(comReserva(100000), hoje);
    expect(com.posicaoAtual! - sem.posicaoAtual!).toBe(100000);
    expect(com.caixaAtual).toBe(sem.caixaAtual);
    expect(com.efeitoDaReserva).toEqual({ naPosicao: 100000, noCaixa: 0 });
  });
  it('lista "onde está o dinheiro" com o saldo de cada conta calculado pelo core', () => {
    const r = obterReserva(comReserva(100000), hoje);
    expect(r.contas).toEqual([
      { id: 'cc', nome: 'Conta corrente', tipo: 'corrente', saldo: 191800, entraNoCaixa: true },
      { id: 'res', nome: 'Reserva', tipo: 'reserva', saldo: 100000, entraNoCaixa: false },
    ]);
    expect(r.totalDaReserva).toBe(100000);
  });
  it('conta sem saldo informado aparece com saldo nulo (o app pergunta)', () => {
    const s = comReserva(1);
    s.saldosInformados = s.saldosInformados.filter((x) => x.contaId !== 'res');
    expect(obterReserva(s, hoje).contas.find((c) => c.id === 'res')?.saldo).toBeNull();
  });
  it('metas de 1, 2 e 3 meses de contas (só compromissos mensais) e quantos meses a reserva cobre', () => {
    const r = obterReserva(comReserva(400000), hoje);
    expect(r.metas).toEqual([
      { meses: 1, valor: 171000, atingida: true },
      { meses: 2, valor: 342000, atingida: true },
      { meses: 3, valor: 513000, atingida: false },
    ]);
    expect(r.mesesCobertos).toBe(2);
  });
  it('sem compromissos mensais não há metas', () => {
    const s = base();
    s.compromissos = [];
    expect(obterReserva(s, hoje).metas).toEqual([]);
  });
  it('o texto de não recomendação é fixo', () => {
    expect(TEXTO_DE_NAO_RECOMENDACAO).toBe('O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.');
  });
  it('sem dados completos a posição é nula (nunca palpite)', () => {
    const s = base();
    s.saldosInformados = [];
    expect(obterReserva(s, hoje).posicaoAtual).toBeNull();
  });
});
