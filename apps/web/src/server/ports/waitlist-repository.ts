import type { Tx } from './db-transaction-executor';

export interface WaitlistEntry {
  email: string;
  /** Instants in ISO 8601. */
  joinedAt: string;
  invitedAt: string | null;
}

/** What a visitor without an account can do. */
export interface SignupRepository {
  isInviteOnly(tx: Tx): Promise<boolean>;
  join(tx: Tx, email: string): Promise<void>;
}

/** The database itself refuses whoever is not an admin. */
export interface InvitesRepository {
  isAdmin(tx: Tx): Promise<boolean>;
  list(tx: Tx): Promise<WaitlistEntry[]>;
  invite(tx: Tx, email: string): Promise<void>;
  remove(tx: Tx, email: string): Promise<void>;
}
