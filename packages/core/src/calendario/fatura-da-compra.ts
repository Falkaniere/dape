import type { Competencia, DataCivil } from '../tipos/marcas.js';
import { ajustarParaDiaUtil } from './dia-util.js';
import { competenciaDe, somarMeses, ultimoDiaValido } from './datas.js';

export interface FaturaConhecida {
  id: string;
  competencia: Competencia;
  fechaEm: DataCivil;
  venceEm: DataCivil;
}

export interface DiasCartao {
  diaFechamento: number;
  diaVencimento: number;
}

type FeriadosPorAno = (ano: number) => ReadonlySet<DataCivil>;

const LIMITE_DE_BUSCA = 24;

/**
 * Datas padrão de uma fatura. A competência é o mês do VENCIMENTO.
 * Vencimento: último dia válido do mês, ajustado para dia útil.
 * Fechamento: no mesmo mês se diaFechamento < diaVencimento; senão no mês anterior. Não é ajustado.
 */
export function datasPadraoDaFatura(
  c: Competencia,
  cartao: DiasCartao,
  feriados: ReadonlySet<DataCivil>,
): { fechaEm: DataCivil; venceEm: DataCivil } {
  const venceEm = ajustarParaDiaUtil(ultimoDiaValido(c, cartao.diaVencimento), feriados);
  const mesDoFechamento = cartao.diaFechamento < cartao.diaVencimento ? c : somarMeses(c, -1);
  return { fechaEm: ultimoDiaValido(mesDoFechamento, cartao.diaFechamento), venceEm };
}

/**
 * A compra cai na primeira fatura com `dataCompra < fechaEm`: a compra NO DIA do fechamento vai para a
 * próxima (🔶 a confirmar no golden real). Usa as datas de `conhecidas` quando a competência existe lá.
 */
export function faturaDaCompra(
  dataCompra: DataCivil,
  cartao: DiasCartao,
  conhecidas: readonly FaturaConhecida[],
  feriadosPorAno: FeriadosPorAno,
): { competencia: Competencia; fechaEm: DataCivil; venceEm: DataCivil; faturaId: string | null } {
  let competencia = competenciaDe(dataCompra);
  for (let i = 0; i < LIMITE_DE_BUSCA; i++, competencia = somarMeses(competencia, 1)) {
    const conhecida = conhecidas.find((f) => f.competencia === competencia);
    const { fechaEm, venceEm } =
      conhecida ?? datasPadraoDaFatura(competencia, cartao, feriadosPorAno(Number(competencia.slice(0, 4))));
    if (dataCompra < fechaEm) return { competencia, fechaEm, venceEm, faturaId: conhecida?.id ?? null };
  }
  throw new Error('Nenhuma fatura encontrada para a compra (datas de fatura inconsistentes)');
}
