/** Opaque transaction: only the adapter knows what is inside. Use cases never open it. */
export interface Tx {
  readonly __tx: unique symbol;
}

/** Claims of the ALREADY VERIFIED user (the `user_id` never comes from the request body or from the AI). */
export interface ClaimsUser {
  sub: string;
  email?: string;
  role: 'authenticated';
}

export interface OptionsTransaction {
  /** Write: starts by locking the user's row (serializes the same user's writes). */
  write?: boolean;
}

export interface ExecutorTransactional {
  /**
   * begin → set local role authenticated → set_config('request.jwt.claims', …, true)
   * → [app.lock_user() if write] → fn(tx) → commit. RLS holds inside the transaction.
   */
  withUserTransaction<T>(claims: ClaimsUser, fn: (tx: Tx) => Promise<T>, options?: OptionsTransaction): Promise<T>;
}
