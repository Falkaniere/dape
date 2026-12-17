/// <reference lib="webworker" />
import { NetworkOnly, StaleWhileRevalidate, Serwist } from 'serwist';
import { regrasDeCache } from '@/sw/regras-de-cache';

/** Só o shell: nenhuma resposta de /api/** é guardada (dado financeiro nunca fica no cache do navegador). */
const serwist = new Serwist({
  precacheEntries: [{ url: '/comeco', revision: 'v1' }],
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: regrasDeCache.map((regra) => ({
    matcher: regra.casa,
    handler: regra.estrategia === 'somente_rede' ? new NetworkOnly() : new StaleWhileRevalidate({ cacheName: 'shell' }),
  })),
});

serwist.addEventListeners();
