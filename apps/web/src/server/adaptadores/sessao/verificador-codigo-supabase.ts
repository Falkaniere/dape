import type { VerificadorDeCodigo } from '../../portas/exclusao-de-conta';

/** Confere o OTP no Auth do Supabase (a sessão devolvida é descartada: só importa o "sim/não"). */
export class VerificadorDeCodigoSupabase implements VerificadorDeCodigo {
  constructor(
    private readonly urlDoProjeto: string,
    private readonly chavePublica: string,
    private readonly buscar: typeof fetch = (...a) => fetch(...a),
  ) {}

  async verificar(email: string, codigo: string): Promise<boolean> {
    if (!/^\d{6}$/.test(codigo)) return false;
    const r = await this.buscar(`${this.urlDoProjeto}/auth/v1/verify`, {
      method: 'POST',
      headers: { apikey: this.chavePublica, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email', email, token: codigo }),
    });
    return r.ok;
  }
}
