import type { CodeVerifier } from '../../ports/account-deletion';

/** Checks the OTP against Supabase Auth (the returned session is discarded: only the yes/no matters). */
export class SupabaseCodeVerifier implements CodeVerifier {
  constructor(
    private readonly projectUrl: string,
    private readonly publicKey: string,
    private readonly find: typeof fetch = (...a) => fetch(...a),
  ) {}

  async verify(email: string, code: string): Promise<boolean> {
    if (!/^\d{6}$/.test(code)) return false;
    const r = await this.find(`${this.projectUrl}/auth/v1/verify`, {
      method: 'POST',
      headers: { apikey: this.publicKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email', email, token: code }),
    });
    return r.ok;
  }
}
