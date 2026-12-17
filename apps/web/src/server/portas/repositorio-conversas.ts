import type { Tx } from './executor-transacional';

export type PapelDaMensagem = 'usuario' | 'assistente' | 'sistema';

export interface MensagemGuardada {
  id: string;
  papel: PapelDaMensagem;
  texto: string;
}

export interface PropostaDaConversa {
  id: string;
  mensagemId: string;
  status: 'pendente' | 'confirmada' | 'descartada' | 'expirada';
  dados: unknown;
  lancamentoId: string | null;
}

/** Conversa do usuário da transação. Mensagens são texto puro (retenção de 90 dias no banco). */
export interface RepositorioConversas {
  /** A conversa mais recente ou uma nova (com o id dado). */
  conversaAtual(tx: Tx, idSeNova: string): Promise<string>;
  adicionar(tx: Tx, mensagem: MensagemGuardada & { conversaId: string }): Promise<void>;
  /** As últimas `n` mensagens em ordem cronológica. */
  ultimas(tx: Tx, conversaId: string, n: number): Promise<MensagemGuardada[]>;
  /** Propostas ligadas às mensagens dadas (o cartão é desenhado a partir do banco). */
  propostasDasMensagens(tx: Tx, mensagemIds: readonly string[]): Promise<PropostaDaConversa[]>;
}
