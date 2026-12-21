/** Upload with the user's identity (bucket policy: only their own `{user_id}/` prefix). */
export interface UserStorage {
  send(token: string, path: string, bytes: Uint8Array, mime: string): Promise<void>;
  download(token: string, path: string): Promise<Uint8Array>;
}

/** Delete files without a user identity (purge and account deletion). Implementation only in `server/privileged/`. */
export interface StoragePrivileged {
  erase(paths: readonly string[]): Promise<void>;
  erasePrefix(prefix: string): Promise<void>;
}
