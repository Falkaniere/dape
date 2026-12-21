import type { RequestCredentials } from '../use-cases/get-request-user';

/** Authorization header and cookies of a standard `Request`. */
export function credentialsOf(request: Request): RequestCredentials {
  const cookies = Object.fromEntries(
    (request.headers.get('cookie') ?? '').split(';').flatMap((p) => {
      const i = p.indexOf('=');
      if (i <= 0) return [];
      const amount = p.slice(i + 1).trim();
      try {
        return [[p.slice(0, i).trim(), decodeURIComponent(amount)] as const];
      } catch {
        return [[p.slice(0, i).trim(), amount] as const];
      }
    }),
  );
  return { authorization: request.headers.get('authorization'), cookies };
}
