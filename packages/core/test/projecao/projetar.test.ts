import { describe, expect, it } from 'vitest';
import { projetar } from '../../src/projecao/projetar.js';
import type { Degrau, Projecao } from '../../src/projecao/projetar.js';
import type { Snapshot } from '../../src/projecao/snapshot.js';
import { c, contaCorrente, d, lanc, parcela, R, snapshotVazio } from './helpers.js';

const params = (gastoDiario: number) => ({ gastoDiario: R(gastoDiario), estrategiaSobra: 'avalanche' as const });

function completa(p: Projecao): Extract<Projecao, { tipo: 'completa' }> {
  if (p.tipo !== 'completa') throw new Error('projeção incompleta');
  return p;
}
const degrau = (p: Projecao, comp: string): Degrau => {
  const r = completa(p).degraus.find((x) => x.competencia === comp);
  if (!r) throw new Error(`sem degrau ${comp}`);
  return r;
};

/** Golden sintético 01: empréstimo no boleto (valores esperados calculados à mão, ver PLANO_PRINCIPAL T18). */
export function golden01(): Snapshot {
  const s = snapshotVazio();
  s.contas.push(contaCorrente('cc'));
  s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2026-12-31'), valor: R(50000) });
  s.rendas.push({ id: 'salario', tipo: 'fixa', valor: R(520000), piso: null, dia: 5, competencia: null, inicio: d('2027-01-01'), fim: null });
  const mensal = (id: string, valor: number, dia: number) => ({
    id, descricao: id, valor: R(valor), recorrencia: 'mensal' as const, diaVencimento: dia, mesVencimento: null, inicio: d('2027-01-01'), fim: null,
  });
  s.compromissos.push(mensal('aluguel', 140000, 5), mensal('luz-condominio', 31000, 18), mensal('internet', 10000, 21), mensal('escola', 64000, 28));
  s.lancamentos.push(lanc('emprestimo', { tipo: 'despesa', valor: R(279000), contaId: 'cc', data: d('2027-01-01'), nParcelas: 9 }));
  for (let i = 1; i <= 9; i++) {
    s.parcelas.push({ ...parcela('emprestimo', i, 9, 31000, c(`2027-0${i}`)), venceEm: d(`2027-0${i}-10`) });
  }
  return s;
}

describe('projetar: golden sintético 01', () => {
  const p = projetar(golden01(), d('2027-01-01'), params(5000));
  it('janeiro: caixa 139000 e posição −109000', () => {
    expect(degrau(p, '2027-01')).toMatchObject({ caixaFimMes: 139000, posicaoFimMes: -109000 });
  });
  it('fevereiro: caixa 243000 e posição 26000', () => {
    expect(degrau(p, '2027-02')).toMatchObject({ caixaFimMes: 243000, posicaoFimMes: 26000 });
  });
  it('mês de saída é fevereiro de 2027', () => expect(completa(p).mesSaida).toBe('2027-02'));
  it('o primeiro degrau é a competência de hoje e há 120 por padrão', () => {
    expect(completa(p).degraus[0]?.competencia).toBe('2027-01');
    expect(completa(p).degraus).toHaveLength(120);
  });
});

describe('projetar: alertas e pendências', () => {
  it('posição melhorando com caixa negativo avisa no mês certo', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    s.cartoes.push({ id: 'cart', nome: 'Itaú', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'cc' });
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2026-12-31'), valor: R(0) });
    s.rendas.push({ id: 'r', tipo: 'fixa', valor: R(100000), piso: null, dia: 5, competencia: null, inicio: d('2027-01-01'), fim: null });
    s.lancamentos.push(lanc('tv', { tipo: 'despesa', valor: R(150000), cartaoId: 'cart', data: d('2026-12-20') }));
    const p = projetar(s, d('2027-01-01'), params(0));
    expect(degrau(p, '2027-01').alertas).toContain('caixa_negativo');
    expect(degrau(p, '2027-01').caixaFimMes).toBe(-50000);
    expect(degrau(p, '2027-02').alertas).not.toContain('caixa_negativo');
    expect(degrau(p, '2027-02').posicaoFimMes).toBeGreaterThan(degrau(p, '2027-01').posicaoFimMes);
  });

  it('conta sem saldo informado → incompleta, nunca um palpite', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    const p = projetar(s, d('2027-01-01'), params(0));
    expect(p).toEqual({
      tipo: 'incompleta',
      pendencias: [{ tipo: 'conta_sem_saldo', id: 'cc', descricao: 'Qual é o saldo de Conta Itaú?' }],
    });
  });

  it('renda recebida com valor diferente gera alerta renda_divergente e não duplica a entrada', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2026-12-31'), valor: R(0) });
    s.rendas.push({ id: 'r', tipo: 'fixa', valor: R(520000), piso: null, dia: 5, competencia: null, inicio: d('2027-01-01'), fim: null });
    s.lancamentos.push(lanc('rec', { tipo: 'receita', valor: R(500000), contaId: 'cc', rendaId: 'r', competencia: c('2027-01'), data: d('2027-01-06') }));
    const p = projetar(s, d('2027-01-10'), params(0));
    expect(degrau(p, '2027-01').alertas).toContain('renda_divergente');
    expect(degrau(p, '2027-01').caixaFimMes).toBe(500000);
    expect(degrau(p, '2027-01').entradas).toBe(500000);
  });

  it('reserva entra na posição e não no caixa', () => {
    const s = golden01();
    const sem = completa(projetar(s, d('2027-01-01'), params(5000)));
    s.contas.push({ id: 'res', nome: 'Reserva', tipo: 'reserva', entraNoCaixa: false, entraNaPosicao: true });
    s.saldosInformados.push({ contaId: 'res', dividaId: null, data: d('2026-12-31'), valor: R(100000) });
    const com = completa(projetar(s, d('2027-01-01'), params(5000)));
    expect(com.degraus[0]?.posicaoFimMes).toBe((sem.degraus[0]?.posicaoFimMes ?? 0) + 100000);
    expect(com.degraus[0]?.caixaFimMes).toBe(sem.degraus[0]?.caixaFimMes);
  });

  it('sem mês de saída no horizonte informa o motivo', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2026-12-31'), valor: R(-1000) });
    const p = completa(projetar(s, d('2027-01-01'), { ...params(100), horizonteMeses: 12 }));
    expect(p.mesSaida).toBeNull();
    expect(p.motivoSemSaida).toBe('horizonte');
    expect(p.degraus).toHaveLength(12);
  });
});
