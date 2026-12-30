export type AuthenticationResult = { ok: true } | { ok: false; message: string };

/** Browser gateway for the 6-digit one-time-code (OTP) e-mail sign-in. */
export interface Authenticator {
  sendCode(email: string): Promise<AuthenticationResult>;
  verifyCode(email: string, code: string): Promise<AuthenticationResult>;
}

/** Ends the session of this browser. Never fails: leaving cannot depend on the network. */
export interface SignOut {
  signOut(): Promise<void>;
}
