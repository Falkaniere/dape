import { describe, expect, it } from 'vitest';
import { projetar } from '../../src/projecao/projetar.js';
import type { Degrau, Projecao } from '../../src/projecao/projetar.js';
import type { Snapshot } from '../../src/projecao/snapshot.js';
import { ppm } from '../../src/tipos/marcas.js';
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

/** Golden sintético 02: cartão + IPVA + rotativo (valores calculados à mão, ver PLANO_PRINCIPAL T18). */
export function golden02(): Snapshot {
  const s = snapshotVazio();
  s.contas.push(contaCorrente('cc'));
  s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2027-02-28'), valor: R(20000) });
  s.rendas.push({ id: 'salario', tipo: 'fixa', valor: R(300000), piso: null, dia: 5, competencia: null, inicio: d('2027-01-01'), fim: null });
  s.cartoes.push({ id: 'cart', nome: 'Itaú', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'cc' });
  s.lancamentos.push(lanc('compra', { tipo: 'despesa', valor: R(40000), cartaoId: 'cart', data: d('2027-02-20') }));
  s.compromissos.push({ id: 'ipva', descricao: 'IPVA', valor: R(60000), recorrencia: 'anual', diaVencimento: 20, mesVencimento: 3, inicio: d('2026-01-01'), fim: null });
  s.dividas.push({ id: 'rotativo', descricao: 'Rotativo', taxa: ppm(145000), pagamentoPlanejado: R(30000), diaVencimento: 15, prioridade: 1, quitadaEm: null });
  s.saldosInformados.push({ contaId: null, dividaId: 'rotativo', data: d('2027-02-28'), valor: R(300000) });
  return s;
}

describe('projetar: golden sintético 02 (dívida com juros)', () => {
  const p = projetar(golden02(), d('2027-03-01'), params(3000));
  it.each([
    ['2027-03', { jurosDivida: 43500, pagamentosDivida: 107000, sobra: 77000, caixaFimMes: 20000, posicaoFimMes: -216500 }],
    ['2027-04', { jurosDivida: 34293, pagamentosDivida: 210000, sobra: 180000, caixaFimMes: 20000, posicaoFimMes: -40793 }],
    ['2027-05', { jurosDivida: 8815, pagamentosDivida: 69608, sobra: 177000, caixaFimMes: 157392, posicaoFimMes: 157392 }],
  ])('%s confere com a conta feita à mão', (comp, esperado) => {
    expect(degrau(p, comp)).toMatchObject(esperado);
  });
  it('mês de saída em maio de 2027', () => expect(completa(p).mesSaida).toBe('2027-05'));
});

describe('projetar: dívidas', () => {
  const rotativoCom = (planejado: number | null, taxa: number | null) => {
    const s = golden02();
    s.dividas = [{ id: 'rotativo', descricao: 'Rotativo', taxa: taxa === null ? null : ppm(taxa), pagamentoPlanejado: planejado === null ? null : R(planejado), diaVencimento: 15, prioridade: 1, quitadaEm: null }];
    return s;
  };
  it('rotativo de 5.000 a 14,5% com renda baixa: dívida cresce, sem data de saída', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2027-02-28'), valor: R(0) });
    s.saldosInformados.push({ contaId: null, dividaId: 'rot', data: d('2027-02-28'), valor: R(500000) });
    s.rendas.push({ id: 'r', tipo: 'fixa', valor: R(60000), piso: null, dia: 5, competencia: null, inicio: d('2027-01-01'), fim: null });
    s.dividas.push({ id: 'rot', descricao: 'Rotativo', taxa: ppm(145000), pagamentoPlanejado: R(0), diaVencimento: 15, prioridade: 1, quitadaEm: null });
    const p = completa(projetar(s, d('2027-03-01'), { ...params(0), horizonteMeses: 24 }));
    expect(p.mesSaida).toBeNull();
    expect(p.motivoSemSaida).toBe('divida_cresce');
    expect(p.degraus[0]?.alertas).toContain('divida_cresce');
  });
  it('dívida sem taxa, sem saldo ou sem pagamento planejado → incompleta', () => {
    expect(projetar(rotativoCom(30000, null), d('2027-03-01'), params(3000))).toMatchObject({
      tipo: 'incompleta', pendencias: [{ tipo: 'divida_sem_taxa', id: 'rotativo' }],
    });
    expect(projetar(rotativoCom(null, 145000), d('2027-03-01'), params(3000))).toMatchObject({
      tipo: 'incompleta', pendencias: [{ tipo: 'divida_sem_pagamento', id: 'rotativo' }],
    });
    const semSaldo = rotativoCom(30000, 145000);
    semSaldo.saldosInformados = semSaldo.saldosInformados.filter((a) => a.dividaId === null);
    expect(projetar(semSaldo, d('2027-03-01'), params(3000))).toMatchObject({
      tipo: 'incompleta', pendencias: [{ tipo: 'divida_sem_saldo', id: 'rotativo' }],
    });
  });
  it('dívida quitada é ignorada', () => {
    const s = rotativoCom(null, null);
    s.dividas = s.dividas.map((x) => ({ ...x, quitadaEm: d('2027-02-01') }));
    expect(projetar(s, d('2027-03-01'), params(3000)).tipo).toBe('completa');
  });
  it('pagamento real de dívida no mês substitui o planejado e reduz o saldo', () => {
    const s = golden02();
    s.lancamentos.push(lanc('pago', { tipo: 'pagamento_divida', valor: R(30000), contaId: 'cc', dividaId: 'rotativo', data: d('2027-03-01') }));
    const p = completa(projetar(s, d('2027-03-01'), params(3000)));
    // saldo no início = 300000 − 30000; juros = 270000 × 14,5% = 39150; planejado restante = 0; sobra inclui o pagamento real
    expect(p.degraus[0]?.jurosDivida).toBe(39150);
  });
});
