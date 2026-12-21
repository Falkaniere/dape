import { describe, expect, it } from 'vitest';
import { credentialsOf } from '@/server/http/credentials';

const req = (h: Record<string, string>) => new Request('http://x', { headers: h });

describe('credentialsOf', () => {
  it('reads Authorization and cookies', () => {
    expect(credentialsOf(req({ authorization: 'Bearer t', cookie: 'a=1; sb-x-auth-token=%7B%22k%22%7D' }))).toEqual({
      authorization: 'Bearer t', cookies: { a: '1', 'sb-x-auth-token': '{"k"}' },
    });
  });
  it('without headers', () => expect(credentialsOf(req({}))).toEqual({ authorization: null, cookies: {} }));
  it('a cookie with invalid escaping does not break it', () => {
    expect(credentialsOf(req({ cookie: 'a=%E0%A4%A' })).cookies['a']).toBe('%E0%A4%A');
  });
});
