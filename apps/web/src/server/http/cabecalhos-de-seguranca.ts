export interface CabecalhoHttp {
  key: string;
  value: string;
}

/**
 * Cabeçalhos de segurança de toda resposta. CSP: tudo só da própria origem; o Next injeta scripts/estilos inline no HTML,
 * então `'unsafe-inline'` é necessário (sem nonce) e `'unsafe-eval'` só existe em desenvolvimento. O navegador fala direto
 * com o Auth do Supabase (login por código) e usa blob: para o worker do pdf.js.
 */
export function cabecalhosDeSeguranca(opcoes: { producao: boolean; urlDoSupabase?: string }): CabecalhoHttp[] {
  const supabase = opcoes.urlDoSupabase ? [new URL(opcoes.urlDoSupabase).origin] : ['https://*.supabase.co'];
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${opcoes.producao ? '' : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${supabase.join(' ')}${opcoes.producao ? '' : ' ws: wss:'}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(opcoes.producao ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
    { key: 'X-Frame-Options', value: 'DENY' },
    ...(opcoes.producao ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
  ];
}
