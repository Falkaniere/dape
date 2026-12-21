export type ResultAuthentication = { ok: true } | { ok: false; message: string };

/** Browser port for passwordless login with a 6-digit email code (OTP). */
export interface Authenticator {
  sendCode(email: string): Promise<ResultAuthentication>;
  verifyCode(email: string, code: string): Promise<ResultAuthentication>;
}
