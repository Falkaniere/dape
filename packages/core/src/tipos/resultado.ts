/** Erros de domínio voltam como valor; `throw` só para invariantes (bug). */
export type Resultado<T, E> = { ok: true; valor: T } | { ok: false; erro: E };

export const ok = <T>(valor: T): Resultado<T, never> => ({ ok: true, valor });
export const falha = <E>(erro: E): Resultado<never, E> => ({ ok: false, erro });
