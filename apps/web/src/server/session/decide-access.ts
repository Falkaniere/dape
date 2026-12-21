export type AccessDecision = 'release' | 'redirect_login' | 'deny_401';

const PUBLIC_EXACT = new Set(['/login', '/start', '/manifest.webmanifest', '/sw.js', '/favicon.ico', '/api/tasks/purge']);
const PUBLIC_BY_PREFIX = ['/_next/', '/icons/'];

/** Pages without a session go to /login; the API answers 401. The scheduled purge uses CRON_SECRET, not a session. */
export function decideAccess(path: string, hasSession: boolean): AccessDecision {
  if (hasSession) return 'release';
  if (path.includes('..')) return path.startsWith('/api/') ? 'deny_401' : 'redirect_login';
  if (PUBLIC_EXACT.has(path) || PUBLIC_BY_PREFIX.some((p) => path.startsWith(p))) return 'release';
  return path.startsWith('/api/') ? 'deny_401' : 'redirect_login';
}
