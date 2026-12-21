import type { UserClaims } from './db-transaction-executor';

/** Missing, expired or forged session. The message never carries the token. */
export class InvalidSession extends Error {
  constructor() {
    super('Sessão inválida');
    this.name = 'SessaoInvalida';
  }
}

export interface SessionVerifier {
  /** Validates the Supabase Auth JWT and returns the claims; throws `InvalidSession` on any failure. */
  verify(token: string): Promise<UserClaims>;
}
