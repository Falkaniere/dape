export interface DocumentOverdue {
  id: string;
  path: string;
}

/** Reads and marks expired documents of ALL users: only exists with service privilege. */
export interface RepositoryPurge {
  /** Expired: `erase_at` has passed, or the batch was decided more than 24 h ago. Never returns the already erased. */
  overdue(now: Date): Promise<DocumentOverdue[]>;
  markErased(ids: readonly string[], now: Date): Promise<void>;
  /** Table retention (`app.purge_expired`): messages 90 days, expired proposals, idempotency 30 days, usage 12 months. */
  purgeRecords(): Promise<Record<string, number>>;
}
