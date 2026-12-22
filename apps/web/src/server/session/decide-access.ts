export type AccessDecision = 'release' | 'redirect_sign_in' | 'deny_401';

const EXACT_PUBLIC = new Set(['/sign-in', '/onboarding', '/manifest.webmanifest', '/sw.js', '/favicon.ico', '/api/tasks/purge', '/api/billing/webhook']);
const PUBLIC_BY_PREFIX = ['/_next/', '/icons/'];

/** Pages without a session go to /sign-in; the API answers 401. The scheduled purge uses CRON_SECRET, not a session, and the billing webhook its signature. */
export function decideAccess(path: string, hasSession: boolean): AccessDecision {
  if (hasSession) return 'release';
  if (path.includes('..')) return path.startsWith('/api/') ? 'deny_401' : 'redirect_sign_in';
  if (EXACT_PUBLIC.has(path) || PUBLIC_BY_PREFIX.some((p) => path.startsWith(p))) return 'release';
  return path.startsWith('/api/') ? 'deny_401' : 'redirect_sign_in';
}
