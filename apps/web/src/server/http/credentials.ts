import type { RequestCredentials } from '../use-cases/request-get-user';

/** Authorization header and cookies of a standard `Request`. */
export function credentialsOf(request: Request): RequestCredentials {
  const cookies = Object.fromEntries(
    (request.headers.get('cookie') ?? '').split(';').flatMap((p) => {
      const i = p.indexOf('=');
      if (i <= 0) return [];
      const value = p.slice(i + 1).trim();
      try {
        return [[p.slice(0, i).trim(), decodeURIComponent(value)] as const];
      } catch {
        return [[p.slice(0, i).trim(), value] as const];
      }
    }),
  );
  return { authorization: request.headers.get('authorization'), cookies };
}
