import type { ClaimsUsuario, Tx } from './executor-transacional';

/** Limite de mensagens por usuário. `false` = passou do limite (a rota responde 429). */
export interface LimiteDeTaxa {
  permitir(claims: ClaimsUsuario): Promise<boolean>;
}

/** Quantas chamadas de IA o usuário da transação fez no último minuto (linhas de `uso_ia`): vale entre instâncias. */
export interface ContadorDeUsoRecente {
  usosNoUltimoMinuto(tx: Tx): Promise<number>;
}
