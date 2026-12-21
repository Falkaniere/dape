import { describe, expect, it } from 'vitest';
import { decideAccess } from '@/server/session/decide-access';

describe('decideAccess', () => {
  it('with a session, everything is let through', () => {
    expect(decideAccess('/map', true)).toBe('release');
    expect(decideAccess('/api/map', true)).toBe('release');
  });
  it('without a session, pages redirect to /login', () => {
    expect(decideAccess('/map', false)).toBe('redirect_login');
    expect(decideAccess('/', false)).toBe('redirect_login');
  });
  it('without a session, the API answers 401', () => {
    expect(decideAccess('/api/map', false)).toBe('deny_401');
    expect(decideAccess('/api/chat', false)).toBe('deny_401');
  });
  it.each(['/login', '/start', '/manifest.webmanifest', '/sw.js', '/icons/icon-192.png', '/_next/static/x.js', '/favicon.ico'])(
    '%s é público', (path) => expect(decideAccess(path, false)).toBe('release'));
  it('the scheduled purge authenticates with its own secret, not by session', () => {
    expect(decideAccess('/api/tasks/purge', false)).toBe('release');
  });
  it('a similar prefix is not public', () => {
    expect(decideAccess('/loginx', false)).toBe('redirect_login');
    expect(decideAccess('/start/../map', false)).toBe('redirect_login');
  });
});
