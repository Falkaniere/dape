import type { FaturaConhecida } from '../calendario/fatura-da-compra.js';
import type { AReceber } from '../ocorrencias/a-receber.js';
import type { Compromisso } from '../ocorrencias/compromissos.js';
import type { Renda } from '../ocorrencias/rendas.js';
import type { Centavos, Competencia, DataCivil, Ppm } from '../tipos/marcas.js';

/** Só tipos: o retrato dos dados do usuário que o core recebe (lançamentos apenas vigentes). */

export type TipoLancamento =
  | 'despesa'
  | 'receita'
  | 'transferencia'
  | 'pagamento_fatura'
  | 'pagamento_divida'
  | 'estorno';

export type TipoConta = 'corrente' | 'poupanca' | 'dinheiro' | 'reserva' | 'investimento';

export interface ContaSnapshot {
  id: string;
  nome: string;
  tipo: TipoConta;
  entraNoCaixa: boolean;
  entraNaPosicao: boolean;
}

export interface SaldoInformado {
  contaId: string | null;
  dividaId: string | null;
  data: DataCivil;
  valor: Centavos;
}

export interface CartaoSnapshot {
  id: string;
  nome: string;
  diaFechamento: number;
  diaVencimento: number;
  contaPagamentoId: string;
}

export type FaturaSnapshot = FaturaConhecida & { cartaoId: string; totalInformado: Centavos | null };

export interface LancamentoSnapshot {
  id: string;
  tipo: TipoLancamento;
  valor: Centavos;
  valorTotal: Centavos;
  data: DataCivil;
  contaId: string | null;
  cartaoId: string | null;
  contaDestinoId: string | null;
  faturaId: string | null;
  dividaId: string | null;
  compromissoId: string | null;
  competencia: Competencia | null;
  rendaId: string | null;
  aReceberId: string | null;
  estornaId: string | null;
  nParcelas: number;
  origem: string;
  idExterno: string | null;
  descricao: string;
}

export interface ParcelaSnapshot {
  lancamentoId: string;
  numero: number;
  total: number;
  valor: Centavos;
  faturaId: string | null;
  venceEm: DataCivil | null;
  competencia: Competencia;
}

export interface DividaSnapshot {
  id: string;
  descricao: string;
  taxa: Ppm | null;
  pagamentoPlanejado: Centavos | null;
  diaVencimento: number | null;
  prioridade: number;
  quitadaEm: DataCivil | null;
}

export interface Snapshot {
  contas: ContaSnapshot[];
  saldosInformados: SaldoInformado[];
  cartoes: CartaoSnapshot[];
  faturas: FaturaSnapshot[];
  lancamentos: LancamentoSnapshot[];
  parcelas: ParcelaSnapshot[];
  compromissos: Compromisso[];
  rendas: Renda[];
  aReceber: AReceber[];
  dividas: DividaSnapshot[];
}

export type FeriadosPorAno = (ano: number) => ReadonlySet<DataCivil>;
