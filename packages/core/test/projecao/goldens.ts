import { ppm } from '../../src/tipos/marcas.js';
import type { Snapshot } from '../../src/projecao/snapshot.js';
import { c, contaCorrente, d, lanc, parcela, R, snapshotVazio } from './helpers.js';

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

