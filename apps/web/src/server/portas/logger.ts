/** Só estes campos podem ser logados. Nada de dado financeiro. */
export type EventoLog = { rota: string; status: number; duracao_ms: number; tokens?: number; user_hash?: string };

export interface Logger {
  info(e: EventoLog): void;
  erro(e: EventoLog): void;
}
