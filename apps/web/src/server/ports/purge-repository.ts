export interface ExpiredDocument {
  id: string;
  path: string;
}

/** Reading and marking expired documents of ALL users: only exists with service privilege. */
export interface PurgeRepository {
  /** Expired: `delete_at` has passed, or the batch was decided more than 24 h ago. Never returns the already deleted. */
  expired(now: Date): Promise<ExpiredDocument[]>;
  markDeleted(ids: readonly string[], now: Date): Promise<void>;
  /** Table retention (`app.purge_expired`): messages 90 days, expired proposals, idempotency 30 days, usage 12 months. */
  purgeRecords(): Promise<Record<string, number>>;
}
