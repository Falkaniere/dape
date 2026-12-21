const CODE_MESSAGE = 'O código tem 6 números.';

/** Only strips spaces (pasting from e-mail often brings "123 456"). */
export function normalizeCode(text: string): string {
  return text.replace(/\s+/g, '');
}

export function validateCode(text: string): { ok: true; code: string } | { ok: false; message: string } {
  const code = normalizeCode(text);
  return /^\d{6}$/.test(code) ? { ok: true, code } : { ok: false, message: CODE_MESSAGE };
}

export function validateEmail(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text.trim());
}
