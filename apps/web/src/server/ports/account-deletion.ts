/** Checks the user's own e-mail code (OTP): reconfirmation before an irreversible action. */
export interface CodeVerifier {
  verify(email: string, code: string): Promise<boolean>;
}

/** Removes the user from Auth (the cascade deletes the data). Implementation only in `server/privileged/`. */
export interface UserDeletion {
  deleteValue(userId: string): Promise<void>;
}
