const MENSAGEM_CODIGO = 'O código tem 6 números.';

/** Tira só os espaços (colagem do e-mail costuma trazer "123 456"). */
export function normalizarCodigo(texto: string): string {
  return texto.replace(/\s+/g, '');
}

export function validarCodigo(texto: string): { ok: true; codigo: string } | { ok: false; mensagem: string } {
  const codigo = normalizarCodigo(texto);
  return /^\d{6}$/.test(codigo) ? { ok: true, codigo } : { ok: false, mensagem: MENSAGEM_CODIGO };
}

export function validarEmail(texto: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(texto.trim());
}
