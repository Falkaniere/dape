import { describe, expect, it } from 'vitest';
import { feriadosBancariosNacionais } from '../../src/calendario/feriados.js';
import { movimentosDeCaixa } from '../../src/projecao/efeitos.js';
import { c, contaCorrente, d, lanc, parcela, R, snapshotVazio } from './helpers.js';

const feriados = (ano: number) => feriadosBancariosNacionais(ano);
const periodo = [d('2026-01-01'), d('2030-12-31')] as const;
const mov = (s: ReturnType<typeof snapshotVazio>) => movimentosDeCaixa(s, periodo[0], periodo[1], feriados);

function comCartao() {
  const s = snapshotVazio();
  s.contas.push(contaCorrente('cc'));
  s.cartoes.push({ id: 'cart', nome: 'Itaú', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'cc' });
  return s;
}

describe('movimentosDeCaixa', () => {
  it('despesa à vista em conta: −valor na data', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente());
    s.lancamentos.push(lanc('a', { tipo: 'despesa', valor: R(8490), contaId: 'cc', data: d('2027-01-06') }));
    expect(mov(s)).toMatchObject([{ data: '2027-01-06', contaId: 'cc', valor: -8490 }]);
  });

  it('receita: +valor na data', () => {
    const s = snapshotVazio();
    s.lancamentos.push(lanc('r', { tipo: 'receita', valor: R(520000), contaId: 'cc', data: d('2027-01-05') }));
    expect(mov(s)).toMatchObject([{ data: '2027-01-05', contaId: 'cc', valor: 520000 }]);
  });

  it('transferência: sai da origem e entra no destino', () => {
    const s = snapshotVazio();
    s.lancamentos.push(lanc('t', { tipo: 'transferencia', valor: R(1000), contaId: 'a', contaDestinoId: 'b', data: d('2027-01-05') }));
    const m = mov(s);
    expect(m).toHaveLength(2);
    expect(m).toEqual(expect.arrayContaining([expect.objectContaining({ contaId: 'a', valor: -1000 }), expect.objectContaining({ contaId: 'b', valor: 1000 })]));
  });

  it('despesa parcelada em conta (boleto): uma saída por vencimento', () => {
    const s = snapshotVazio();
    s.lancamentos.push(lanc('emp', { tipo: 'despesa', valor: R(93000), contaId: 'cc', data: d('2027-01-01'), nParcelas: 3 }));
    s.parcelas.push(
      { ...parcela('emp', 1, 3, 31000, c('2027-01')), venceEm: d('2027-01-10') },
      { ...parcela('emp', 2, 3, 31000, c('2027-02')), venceEm: d('2027-02-10') },
      { ...parcela('emp', 3, 3, 31000, c('2027-03')), venceEm: d('2027-03-10') },
    );
    const m = mov(s);
    expect(m.map((x) => [x.data, x.valor])).toEqual([['2027-01-10', -31000], ['2027-02-10', -31000], ['2027-03-10', -31000]]);
    expect(m.every((x) => x.categoria === 'parcela_conta')).toBe(true);
  });

  it('compra no cartão: sem efeito direto; a fatura sai da conta de pagamento no vencimento', () => {
    const s = comCartao();
    s.lancamentos.push(lanc('tv', { tipo: 'despesa', valor: R(40000), cartaoId: 'cart', data: d('2027-02-20') }));
    expect(mov(s)).toMatchObject([{ data: '2027-03-10', contaId: 'cc', valor: -40000, categoria: 'fatura' }]);
  });

  it('compra em 10x no cartão: 10 débitos de 18000 nas faturas de 2027-03 a 2027-12', () => {
    const s = comCartao();
    s.lancamentos.push(lanc('tv', { tipo: 'despesa', valor: R(180000), cartaoId: 'cart', data: d('2027-02-20'), nParcelas: 10 }));
    for (let i = 0; i < 10; i++) s.parcelas.push(parcela('tv', i + 1, 10, 18000, c(`2027-${String(i + 3).padStart(2, '0')}`)));
    const m = mov(s);
    expect(m).toHaveLength(10);
    expect(m.every((x) => x.valor === -18000 && x.contaId === 'cc')).toBe(true);
    expect(m.map((x) => x.data.slice(0, 7))).toEqual(['2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11', '2027-12']);
  });

  it('pagamento_fatura registrado substitui o débito previsto (não debita duas vezes)', () => {
    const s = comCartao();
    s.faturas.push({ id: 'f-mar', cartaoId: 'cart', competencia: c('2027-03'), fechaEm: d('2027-03-03'), venceEm: d('2027-03-10'), totalInformado: null });
    s.lancamentos.push(lanc('tv', { tipo: 'despesa', valor: R(40000), cartaoId: 'cart', data: d('2027-02-20') }));
    s.lancamentos.push(lanc('pg', { tipo: 'pagamento_fatura', valor: R(40000), contaId: 'cc', faturaId: 'f-mar', data: d('2027-03-08') }));
    expect(mov(s)).toMatchObject([{ data: '2027-03-08', contaId: 'cc', valor: -40000, categoria: 'fatura' }]);
  });

  it('estorno de compra no cartão credita a fatura em que o estorno cai', () => {
    const s = comCartao();
    s.lancamentos.push(lanc('tv', { tipo: 'despesa', valor: R(40000), cartaoId: 'cart', data: d('2027-02-20') }));
    s.lancamentos.push(lanc('est', { tipo: 'estorno', valor: R(40000), cartaoId: 'cart', estornaId: 'tv', data: d('2027-03-15') }));
    // compra em fev → fatura de março (−40000); estorno em 15/03 → fatura de abril (+40000)
    expect(mov(s).map((x) => [x.data.slice(0, 7), x.valor])).toEqual([['2027-03', -40000], ['2027-04', 40000]]);
  });

  it('estorno de despesa em conta devolve o valor na data do estorno', () => {
    const s = snapshotVazio();
    s.lancamentos.push(lanc('a', { tipo: 'despesa', valor: R(5000), contaId: 'cc', data: d('2027-01-06') }));
    s.lancamentos.push(lanc('e', { tipo: 'estorno', valor: R(5000), contaId: 'cc', estornaId: 'a', data: d('2027-01-09') }));
    expect(mov(s).map((x) => x.valor)).toEqual([-5000, 5000]);
  });

  it('pagamento de dívida sai da conta', () => {
    const s = snapshotVazio();
    s.lancamentos.push(lanc('p', { tipo: 'pagamento_divida', valor: R(30000), contaId: 'cc', dividaId: 'rot', data: d('2027-03-15') }));
    expect(mov(s)).toMatchObject([{ valor: -30000, categoria: 'pagamento_divida' }]);
  });

  it('respeita o intervalo [de, ate]', () => {
    const s = snapshotVazio();
    s.lancamentos.push(lanc('a', { tipo: 'receita', valor: R(100), contaId: 'cc', data: d('2027-01-05') }));
    expect(movimentosDeCaixa(s, d('2027-01-06'), d('2027-01-31'), feriados)).toEqual([]);
    expect(movimentosDeCaixa(s, d('2027-01-01'), d('2027-01-04'), feriados)).toEqual([]);
  });
});
