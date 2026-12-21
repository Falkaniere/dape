/** Domain errors come back as a value; `throw` only for invariants (bug). */
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export const ok = <T>(amount: T): Result<T, never> => ({ ok: true, value: amount });
export const failure = <E>(error: E): Result<never, E> => ({ ok: false, error });
