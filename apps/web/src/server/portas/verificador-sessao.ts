import type { ClaimsUsuario } from './executor-transacional';

/** Sessão ausente, expirada ou forjada. A mensagem nunca carrega o token. */
export class SessaoInvalida extends Error {
  constructor() {
    super('Sessão inválida');
    this.name = 'SessaoInvalida';
  }
}

export interface VerificadorSessao {
  /** Valida o JWT do Supabase Auth e devolve as claims; lança `SessaoInvalida` em qualquer falha. */
  verificar(token: string): Promise<ClaimsUsuario>;
}
