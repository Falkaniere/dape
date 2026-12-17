import type { Centavos, Competencia, DataCivil } from '@dape/core';
import type { Tx } from './executor-transacional';

export interface NovoLancamento {
  id: string;
  tipo: string;
  valor: Centavos;
  valorTotal: Centavos;
  data: DataCivil;
  descricao: string;
  categoria: string | null;
  contaId: string | null;
  cartaoId: string | null;
  contaDestinoId: string | null;
  faturaId: string | null;
  dividaId: string | null;
  compromissoId: string | null;
  rendaId: string | null;
  competencia: Competencia | null;
  estornaId: string | null;
  parcelas: number;
  jurosPpm: number | null;
  origem: string;
  propostaId: string;
  documentoId: string | null;
  duplicataDeId: string | null;
}

export interface NovaParcela {
  id: string;
  lancamentoId: string;
  numero: number;
  total: number;
  valor: Centavos;
  faturaId: string | null;
  venceEm: DataCivil | null;
  competencia: Competencia;
}

export interface NovaFatura {
  id: string;
  cartaoId: string;
  competencia: Competencia;
  fechaEm: DataCivil;
  venceEm: DataCivil;
}

export type ResultadoDesfazer = 'desfeito' | 'ja_desfeito' | 'nao_encontrado';

export interface RepositorioLancamentos {
  /** Insere o lançamento e TODAS as suas parcelas na mesma chamada (a soma é conferida no commit). */
  inserir(tx: Tx, lancamento: NovoLancamento, parcelas: NovaParcela[], faturasNovas: NovaFatura[]): Promise<void>;
  desfazer(tx: Tx, id: string, quando: Date): Promise<ResultadoDesfazer>;
  acharOuCriarTerceiro(tx: Tx, apelido: string, idNovo: string): Promise<string>;
  inserirAReceber(tx: Tx, a: { id: string; terceiroId: string; lancamentoId: string; valor: Centavos | null }): Promise<void>;
}
