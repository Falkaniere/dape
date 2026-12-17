import { describe, expect, it } from 'vitest';
import { credenciaisDe } from '@/server/http/credenciais';

const req = (h: Record<string, string>) => new Request('http://x', { headers: h });

describe('credenciaisDe', () => {
  it('lê Authorization e cookies', () => {
    expect(credenciaisDe(req({ authorization: 'Bearer t', cookie: 'a=1; sb-x-auth-token=%7B%22k%22%7D' }))).toEqual({
      authorization: 'Bearer t', cookies: { a: '1', 'sb-x-auth-token': '{"k"}' },
    });
  });
  it('sem cabeçalhos', () => expect(credenciaisDe(req({}))).toEqual({ authorization: null, cookies: {} }));
  it('cookie com escape inválido não derruba', () => {
    expect(credenciaisDe(req({ cookie: 'a=%E0%A4%A' })).cookies['a']).toBe('%E0%A4%A');
  });
});
