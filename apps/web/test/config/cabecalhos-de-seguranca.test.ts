import { describe, expect, it } from 'vitest';
import config from '../../next.config';
import { cabecalhosDeSeguranca } from '@/server/http/cabecalhos-de-seguranca';

const mapa = (producao: boolean, urlDoSupabase?: string) =>
  Object.fromEntries(cabecalhosDeSeguranca({ producao, ...(urlDoSupabase ? { urlDoSupabase } : {}) }).map((h) => [h.key, h.value]));

describe('cabeçalhos de segurança', () => {
  it('estão presentes: CSP, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options e HSTS em produção', () => {
    const h = mapa(true);
    expect(Object.keys(h).sort()).toEqual(['Content-Security-Policy', 'Permissions-Policy', 'Referrer-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options']);
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(h['Permissions-Policy']).toContain('geolocation=()');
  });

  it('a CSP é estrita: só a própria origem, sem eval em produção, sem plugins e sem ser embutido em outro site', () => {
    const csp = mapa(true, 'https://projeto.supabase.co')['Content-Security-Policy'] as string;
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self' https://projeto.supabase.co");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toMatch(/\*(?!\.supabase)/);
  });

  it('em desenvolvimento libera eval e websocket (HMR) e dispensa o HSTS', () => {
    const h = mapa(false);
    expect(h['Content-Security-Policy']).toContain("'unsafe-eval'");
    expect(h['Content-Security-Policy']).toContain('ws:');
    expect(h['Strict-Transport-Security']).toBeUndefined();
  });

  it('o next.config aplica os cabeçalhos a todas as rotas e gera build standalone', async () => {
    const regras = await config.headers?.();
    expect(regras).toHaveLength(1);
    expect(regras?.[0]?.source).toBe('/:path*');
    expect(regras?.[0]?.headers.map((h) => h.key)).toContain('Content-Security-Policy');
    expect(config.output).toBe('standalone');
    expect(config.poweredByHeader).toBe(false);
  });
});
