import { centavos, dataCivil, feriadosBancariosNacionais, movimentosDeCaixa, projetar, saldoDaConta } from '@dape/core';
import type { Centavos, DataCivil, Snapshot } from '@dape/core';

export const TEXTO_DE_NAO_RECOMENDACAO = 'O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.';

export interface ContaDoDinheiro {
  id: string;
  nome: string;
  tipo: string;
  saldo: Centavos | null;
  entraNoCaixa: boolean;
}
export interface MetaDeReserva {
  meses: 1 | 2 | 3;
  valor: Centavos;
  atingida: boolean;
}
export interface Reserva {
  contas: ContaDoDinheiro[];
  totalDaReserva: Centavos;
  /** A reserva conta na posição e NÃO no caixa. */
  efeitoDaReserva: { naPosicao: Centavos; noCaixa: Centavos };
  posicaoAtual: Centavos | null;
  caixaAtual: Centavos | null;
  metas: MetaDeReserva[];
  mesesCobertos: number;
}

/** Tela Reserva: "primeiro o chão, depois a reserva". Todo número vem do core. */
export function obterReserva(s: Snapshot, hoje: DataCivil): Reserva {
  const movimentos = movimentosDeCaixa(s, dataCivil('0001-01-01'), dataCivil('9999-12-31'), feriadosBancariosNacionais);
  const contas = s.contas.map((c): ContaDoDinheiro => {
    const saldo = saldoDaConta(s, c.id, hoje, movimentos);
    return { id: c.id, nome: c.nome, tipo: c.tipo, saldo: saldo.ok ? saldo.valor : null, entraNoCaixa: c.entraNoCaixa };
  });
  const totalDaReserva = centavos(contas.filter((c) => c.tipo === 'reserva').reduce((t, c) => t + (c.saldo ?? 0), 0));

  const parametros = { gastoDiario: centavos(0), estrategiaSobra: 'avalanche' as const, horizonteMeses: 1 };
  const projecao = projetar(s, hoje, parametros);
  const primeiro = projecao.tipo === 'completa' ? projecao.degraus[0] : undefined;

  const custoMensal = s.compromissos.filter((c) => c.recorrencia === 'mensal').reduce((t, c) => t + c.valor, 0);
  const metas: MetaDeReserva[] = custoMensal === 0 ? [] : ([1, 2, 3] as const).map((meses) => ({
    meses, valor: centavos(custoMensal * meses), atingida: totalDaReserva >= custoMensal * meses,
  }));

  return {
    contas, totalDaReserva,
    efeitoDaReserva: { naPosicao: totalDaReserva, noCaixa: centavos(0) },
    posicaoAtual: primeiro?.posicaoFimMes ?? null,
    caixaAtual: primeiro?.caixaFimMes ?? null,
    metas,
    mesesCobertos: custoMensal === 0 ? 0 : Math.floor(totalDaReserva / custoMensal),
  };
}
