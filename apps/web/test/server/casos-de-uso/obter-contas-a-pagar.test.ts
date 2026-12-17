import { describe, expect, it } from 'vitest';
import { centavos, competencia, dataCivil } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { obterContasAPagar } from '@/server/casos-de-uso/obter-contas-a-pagar';

const hoje = dataCivil('2026-12-17');
const d = dataCivil;
const mensal = (id: string, descricao: string, valor: number, dia: number) => ({
  id, descricao, valor: centavos(valor), recorrencia: 'mensal' as const, diaVencimento: dia, mesVencimento: null, inicio: d('2026-01-01'), fim: null,
});
function snapshot(extra: Partial<Snapshot> = {}): Snapshot {
  return {
    contas: [], saldosInformados: [], cartoes: [], faturas: [], lancamentos: [], parcelas: [], aReceber: [], dividas: [], rendas: [],
    compromissos: [mensal('luz', 'Luz e condomínio', 31000, 18), mensal('net', 'Internet', 10000, 21), mensal('esc', 'Escola', 64000, 28),
      { ...mensal('alug', 'Aluguel', 140000, 5), inicio: d('2027-01-01') }, mensal('tarde', 'Seguro', 5000, 22)],
    ...extra,
  };
}
const lanc = (id: string, descricao: string, valor: number, n: number) => ({
  id, tipo: 'despesa' as const, valor: centavos(valor), valorTotal: centavos(valor), data: d('2026-10-05'), contaId: 'cc', cartaoId: null,
  contaDestinoId: null, faturaId: null, dividaId: null, compromissoId: null, competencia: null, rendaId: null, aReceberId: null,
  estornaId: null, nParcelas: n, origem: 'manual', idExterno: null, descricao,
});
const parcelas = (id: string, valor: number, de: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const [a, m] = de.split('-').map(Number) as [number, number];
    const idx = (a * 12 + m - 1) + i;
    const comp = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
    return { lancamentoId: id, numero: i + 1, total: n, valor: centavos(valor), faturaId: null, venceEm: d(`${comp}-10`), competencia: competencia(comp) };
  });

describe('obterContasAPagar: períodos', () => {
  const r = obterContasAPagar(snapshot(), hoje);
  it('"Até 31 de dezembro" traz o que falta no mês, com dia, dia da semana e total', () => {
    expect(r.periodos[0]?.titulo).toBe('Até 31 de dezembro');
    expect(r.periodos[0]?.itens.map((i) => [i.descricao, i.dia, i.diaDaSemana, i.valor])).toEqual([
      ['Luz e condomínio', 18, 'sex', 31000], ['Internet', 21, 'seg', 10000], ['Seguro', 22, 'ter', 5000], ['Escola', 28, 'seg', 64000],
    ]);
    expect(r.periodos[0]?.total).toBe(110000);
  });
  it('o mês seguinte é dividido em "Começo de janeiro" (até o dia 15) e "Fim de janeiro"', () => {
    expect(r.periodos[1]?.titulo).toBe('Começo de janeiro');
    expect(r.periodos[1]?.itens.map((i) => i.descricao)).toEqual(['Aluguel']);
    expect(r.periodos[2]?.titulo).toBe('Fim de janeiro');
    expect(r.periodos[2]?.itens.map((i) => i.descricao)).toEqual(['Luz e condomínio', 'Internet', 'Seguro', 'Escola']);
  });
  it('o vencimento em fim de semana vai para o dia útil (e muda o dia exibido)', () => {
    // 2027-01-03... aluguel dia 5 de janeiro de 2027 é terça: sem mudança; dia 28/02 é domingo → 01/03
    const fev = obterContasAPagar(snapshot(), d('2027-02-10'));
    expect(fev.periodos.find((p) => p.titulo === 'Até 28 de fevereiro')?.itens.find((i) => i.descricao === 'Escola')).toBeUndefined();
    expect(fev.periodos.find((p) => p.titulo.includes('março'))?.itens.some((i) => i.descricao === 'Escola' && i.dia === 1)).toBe(true);
  });
  it('contas já pagas não aparecem', () => {
    const pago = { ...lanc('p', 'Pagamento luz', 31000, 1), compromissoId: 'luz', competencia: competencia('2026-12') };
    const s = snapshot({ lancamentos: [pago] });
    expect(obterContasAPagar(s, hoje).periodos[0]?.itens.map((i) => i.descricao)).not.toContain('Luz e condomínio');
  });
  it('contas vencidas e não pagas saem do "Até 31" e vão para um grupo próprio', () => {
    const r2 = obterContasAPagar(snapshot(), d('2026-12-25'));
    expect(r2.periodos.find((p) => p.titulo === 'Até 31 de dezembro')?.itens.map((i) => i.descricao)).toEqual(['Escola']);
    // …mas as que venceram e não foram pagas aparecem à parte (nunca somem em silêncio)
    expect(r2.periodos[0]?.titulo).toBe('Já venceram e ainda não foram pagas');
    expect(r2.periodos[0]?.itens.map((i) => i.descricao)).toEqual(['Luz e condomínio', 'Internet', 'Seguro']);
  });
});

describe('obterContasAPagar: parcelas', () => {
  const s = snapshot({
    lancamentos: [lanc('cel', 'Celular', 19000, 9), lanc('gel', 'Geladeira', 24000, 9), lanc('emp', 'Empréstimo', 31000, 9)],
    parcelas: [...parcelas('cel', 19000, '2026-10', 9), ...parcelas('gel', 24000, '2026-10', 9), ...parcelas('emp', 31000, '2026-10', 9)],
  });
  const r = obterContasAPagar(s, hoje);
  it('lista cada compra parcelada com o valor da parcela e o mês em que acaba', () => {
    expect(r.parcelas.itens.map((i) => [i.descricao, i.valorParcela, i.restantes, i.fimEm])).toEqual([
      ['Celular', 19000, 7, '2027-06'], ['Geladeira', 24000, 7, '2027-06'], ['Empréstimo', 31000, 7, '2027-06'],
    ]);
  });
  it('resume: total mensal e o mês em que nenhuma parcela sobra', () => {
    expect(r.parcelas.titulo).toBe('Celular e mais duas');
    expect(r.parcelas.totalMensal).toBe(74000);
    expect(r.parcelas.mesSemParcelas).toBe('2027-07');
  });
  it('linha do tempo dos próximos 12 meses indica quem ainda está ativo', () => {
    expect(r.parcelas.linhaDoTempo).toHaveLength(12);
    expect(r.parcelas.linhaDoTempo[0]).toEqual({ competencia: '2026-12', ativos: ['cel', 'gel', 'emp'] });
    expect(r.parcelas.linhaDoTempo[7]).toEqual({ competencia: '2027-07', ativos: [] });
  });
  it('sem parcelas: resumo vazio', () => {
    const vazio = obterContasAPagar(snapshot(), hoje).parcelas;
    expect(vazio).toMatchObject({ itens: [], totalMensal: 0, mesSemParcelas: null, titulo: '' });
  });
  it('compra à vista (1 parcela) e parcelas já quitadas não entram', () => {
    const r2 = obterContasAPagar(snapshot({ lancamentos: [lanc('a', 'À vista', 100, 1)], parcelas: parcelas('a', 100, '2026-12', 1) }), hoje);
    expect(r2.parcelas.itens).toEqual([]);
  });
});
