import type { ClaimsUser } from './executor-transactional';

/** Missing, expired or forged session. The message never carries the token. */
export class SessionInvalid extends Error {
  constructor() {
    super('Invalid session');
    this.name = 'SessionInvalid';
  }
}

export interface VerifierSession {
  /** Validates the Supabase Auth JWT and returns the claims; throws `InvalidSession` on any failure. */
  verify(token: string): Promise<ClaimsUser>;
}
