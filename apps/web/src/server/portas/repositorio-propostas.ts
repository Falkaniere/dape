import type { Tx } from './executor-transacional';

export interface NovaProposta {
  id: string;
  dados: unknown;
  camposFaltantes: string[];
  suspeitaDuplicataDe: string | null;
  loteId?: string | null;
  mensagemId?: string | null;
}

export interface PropostaBloqueada {
  id: string;
  status: 'pendente' | 'confirmada' | 'descartada' | 'expirada';
  dados: unknown;
  camposFaltantes: string[];
  lancamentoId: string | null;
}

export interface PersistenciaDeProposta {
  /** Grava a proposta como `pendente`: ela NÃO afeta o Mapa até ser confirmada. O dono vem da transação. */
  inserir(tx: Tx, proposta: NovaProposta): Promise<void>;
}

export interface RepositorioPropostas extends PersistenciaDeProposta {
  /** `select … for update`: serializa confirmações concorrentes da mesma proposta. */
  bloquear(tx: Tx, id: string): Promise<PropostaBloqueada | null>;
  marcarConfirmada(tx: Tx, id: string, lancamentoId: string): Promise<void>;
  /** Propostas `a_receber` pendentes ligadas à proposta do lançamento. */
  irmasAReceber(tx: Tx, propostaId: string): Promise<{ id: string; dados: unknown }[]>;
}
