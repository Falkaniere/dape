import { describe, expect, it } from 'vitest';
import { decideAccess } from '@/server/session/decide-access';

describe('decideAccess', () => {
  it('with a session, everything is let through', () => {
    expect(decideAccess('/map', true)).toBe('release');
    expect(decideAccess('/api/transactions', true)).toBe('release');
  });
  it('without a session, pages redirect to /sign-in', () => {
    expect(decideAccess('/map', false)).toBe('redirect_sign_in');
  });
  it('without a session, the bare address opens the presentation of the app', () => {
    expect(decideAccess('/', false)).toBe('redirect_onboarding');
  });
  it('without a session, the API answers 401', () => {
    expect(decideAccess('/api/transactions', false)).toBe('deny_401');
    expect(decideAccess('/api/chat', false)).toBe('deny_401');
    expect(decideAccess('/api/invites', false)).toBe('deny_401');
  });
  it.each(['/sign-in', '/onboarding', '/privacy', '/api/waitlist', '/manifest.webmanifest', '/sw.js', '/icons/icon-192.png', '/_next/static/x.js', '/favicon.ico'])(
    '%s é público', (path) => expect(decideAccess(path, false)).toBe('release'));
  it('the scheduled purge authenticates with its own secret, not by session', () => {
    expect(decideAccess('/api/tasks/purge', false)).toBe('release');
  });
  it('a similar prefix is not public', () => {
    expect(decideAccess('/entrarx', false)).toBe('redirect_sign_in');
    expect(decideAccess('/onboarding/../map', false)).toBe('redirect_sign_in');
  });
});
