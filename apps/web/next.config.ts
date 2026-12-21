import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import { securityHeaders } from './src/server/http/security-headers';

const monorepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const config: NextConfig = {
  transpilePackages: ['@dape/core'],
  poweredByHeader: false,
  // For the future VPS (`node server.js`); ignored on Vercel. The monorepo root is included in file tracing.
  output: 'standalone',
  outputFileTracingRoot: monorepoRoot,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders({ production: process.env.NODE_ENV === 'production', ...(process.env['NEXT_PUBLIC_SUPABASE_URL'] ? { supabaseUrl: process.env['NEXT_PUBLIC_SUPABASE_URL'] } : {}) }),
      },
    ];
  },
};

export default config;
