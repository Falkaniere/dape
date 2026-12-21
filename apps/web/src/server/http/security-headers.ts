export interface HttpHeader {
  key: string;
  value: string;
}

/**
 * Security headers for every response. CSP: everything only from the own origin; Next injects inline scripts/styles into the HTML,
 * so `'unsafe-inline'` is needed (no nonce) and `'unsafe-eval'` exists only in development. The browser talks directly
 * to Supabase Auth (code sign-in) and uses blob: for the pdf.js worker.
 */
export function securityHeaders(options: { production: boolean; supabaseUrl?: string }): HttpHeader[] {
  const supabase = options.supabaseUrl ? [new URL(options.supabaseUrl).origin] : ['https://*.supabase.co'];
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${options.production ? '' : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${supabase.join(' ')}${options.production ? '' : ' ws: wss:'}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(options.production ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
    { key: 'X-Frame-Options', value: 'DENY' },
    ...(options.production ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
  ];
}
