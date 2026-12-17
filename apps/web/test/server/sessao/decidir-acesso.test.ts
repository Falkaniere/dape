import { describe, expect, it } from 'vitest';
import { decidirAcesso } from '@/server/sessao/decidir-acesso';

describe('decidirAcesso', () => {
  it('com sessão, tudo é liberado', () => {
    expect(decidirAcesso('/mapa', true)).toBe('liberar');
    expect(decidirAcesso('/api/mapa', true)).toBe('liberar');
  });
  it('sem sessão, páginas redirecionam para /entrar', () => {
    expect(decidirAcesso('/mapa', false)).toBe('redirecionar_entrar');
    expect(decidirAcesso('/', false)).toBe('redirecionar_entrar');
  });
  it('sem sessão, a API responde 401', () => {
    expect(decidirAcesso('/api/mapa', false)).toBe('negar_401');
    expect(decidirAcesso('/api/chat', false)).toBe('negar_401');
  });
  it.each(['/entrar', '/comeco', '/manifest.webmanifest', '/sw.js', '/icons/icon-192.png', '/_next/static/x.js', '/favicon.ico'])(
    '%s é público', (caminho) => expect(decidirAcesso(caminho, false)).toBe('liberar'));
  it('o expurgo agendado se autentica por segredo próprio, não por sessão', () => {
    expect(decidirAcesso('/api/tarefas/expurgo', false)).toBe('liberar');
  });
  it('prefixo parecido não é público', () => {
    expect(decidirAcesso('/entrarx', false)).toBe('redirecionar_entrar');
    expect(decidirAcesso('/comeco/../mapa', false)).toBe('redirecionar_entrar');
  });
});
