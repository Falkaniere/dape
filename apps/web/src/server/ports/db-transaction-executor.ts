/** Opaque transaction: only the adapter knows what is inside. The use cases never open it. */
export interface Tx {
  readonly __tx: unique symbol;
}

/** Claims of the ALREADY VERIFIED user (the `user_id` never comes from the request body or from the AI). */
export interface UserClaims {
  sub: string;
  email?: string;
  role: 'authenticated';
}

export interface DbTransactionOptions {
  /** Write: starts by locking the user's row (serializes writes of the same user). */
  write?: boolean;
}

export interface DbTransactionExecutor {
  /**
   * begin → set local role authenticated → set_config('request.jwt.claims', …, true)
   * → [app.lock_user() if write] → fn(tx) → commit. RLS applies inside the transaction.
   */
  withUserDbTransaction<T>(claims: UserClaims, fn: (tx: Tx) => Promise<T>, options?: DbTransactionOptions): Promise<T>;
}

/** For who has no session yet: the same role, with no claims, so RLS shows nothing and only functions open to visitors work. */
export interface VisitorDbTransactionExecutor {
  withVisitorDbTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
