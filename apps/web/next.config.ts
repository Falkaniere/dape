import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import { cabecalhosDeSeguranca } from './src/server/http/cabecalhos-de-seguranca';

const raizDoMonorepo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const config: NextConfig = {
  transpilePackages: ['@dape/core'],
  poweredByHeader: false,
  // Para a VPS futura (`node server.js`); na Vercel é ignorado. A raiz do monorepo entra no rastreamento dos arquivos.
  output: 'standalone',
  outputFileTracingRoot: raizDoMonorepo,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: cabecalhosDeSeguranca({ producao: process.env.NODE_ENV === 'production', ...(process.env['NEXT_PUBLIC_SUPABASE_URL'] ? { urlDoSupabase: process.env['NEXT_PUBLIC_SUPABASE_URL'] } : {}) }),
      },
    ];
  },
};

export default config;
