import { describe, expect, it } from 'vitest';
import config from '../../next.config';
import { securityHeaders } from '@/server/http/security-headers';

const map = (production: boolean, supabaseUrl?: string) =>
  Object.fromEntries(securityHeaders({ production, ...(supabaseUrl ? { supabaseUrl } : {}) }).map((h) => [h.key, h.value]));

describe('security headers', () => {
  it('are present: CSP, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options and HSTS in production', () => {
    const h = map(true);
    expect(Object.keys(h).sort()).toEqual(['Content-Security-Policy', 'Permissions-Policy', 'Referrer-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options']);
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(h['Permissions-Policy']).toContain('geolocation=()');
  });

  it('the CSP is strict: only the same origin, no eval in production, no plugins and not embeddable in another site', () => {
    const csp = map(true, 'https://project.supabase.co')['Content-Security-Policy'] as string;
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self' https://project.supabase.co");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toMatch(/\*(?!\.supabase)/);
  });

  it('in development it allows eval and websocket (HMR) and skips HSTS', () => {
    const h = map(false);
    expect(h['Content-Security-Policy']).toContain("'unsafe-eval'");
    expect(h['Content-Security-Policy']).toContain('ws:');
    expect(h['Strict-Transport-Security']).toBeUndefined();
  });

  it('next.config applies the headers to all routes and generates a standalone build', async () => {
    const rules = await config.headers?.();
    expect(rules).toHaveLength(1);
    expect(rules?.[0]?.source).toBe('/:path*');
    expect(rules?.[0]?.headers.map((h) => h.key)).toContain('Content-Security-Policy');
    expect(config.output).toBe('standalone');
    expect(config.poweredByHeader).toBe(false);
  });
});
