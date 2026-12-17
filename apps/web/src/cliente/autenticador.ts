export type ResultadoAutenticacao = { ok: true } | { ok: false; mensagem: string };

/** Porta do navegador para o login por código (OTP) de 6 dígitos por e-mail. */
export interface Autenticador {
  enviarCodigo(email: string): Promise<ResultadoAutenticacao>;
  verificarCodigo(email: string, codigo: string): Promise<ResultadoAutenticacao>;
}
