import type { Centavos, Competencia, DataCivil, Ppm } from '@dape/core';
import type { Tx } from './executor-transacional';

/** Linhas a inserir. O `user_id` NUNCA está aqui: o banco o preenche com `auth.uid()` da transação. */
export type InsercaoCadastro =
  | { tipo: 'contas'; id: string; nome: string; conta: string; entraNoCaixa: boolean; entraNaPosicao: boolean }
  | { tipo: 'cartoes'; id: string; nome: string; diaFechamento: number; diaVencimento: number; contaPagamentoId: string }
  | {
      tipo: 'compromissos'; id: string; descricao: string; valor: Centavos; recorrencia: string; diaVencimento: number;
      mesVencimento: number | null; inicio: DataCivil; fim: DataCivil | null;
    }
  | {
      tipo: 'dividas'; id: string; divida: string; credor: string; taxa: Ppm | null; pagamentoPlanejado: Centavos | null;
      diaVencimento: number | null; prioridade: number;
    }
  | {
      tipo: 'rendas'; id: string; renda: string; descricao: string; valor: Centavos | null; piso: Centavos | null; dia: number | null;
      competencia: Competencia | null; inicio: DataCivil; fim: DataCivil | null; contaId: string;
    }
  | { tipo: 'saldos'; id: string; contaId: string | null; dividaId: string | null; data: DataCivil; valor: Centavos };

export type AlvoArquivavel = 'conta' | 'cartao' | 'compromisso' | 'renda';

export interface RepositorioCadastros {
  inserir(tx: Tx, linha: InsercaoCadastro): Promise<void>;
  /** Arquiva (nunca apaga). Devolve false se o id não existe OU é de outro usuário (mesma resposta). */
  arquivar(tx: Tx, alvo: AlvoArquivavel, id: string, quando: Date): Promise<boolean>;
}
