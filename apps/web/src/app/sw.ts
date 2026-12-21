/// <reference lib="webworker" />
import { NetworkOnly, StaleWhileRevalidate, Serwist } from 'serwist';
import { cacheRules } from '@/sw/cache-rules';

/** Shell only: no /api/** response is stored (financial data never stays in the browser cache). */
const serwist = new Serwist({
  precacheEntries: [{ url: '/start', revision: 'v1' }],
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: cacheRules.map((rule) => ({
    matcher: rule.home,
    handler: rule.strategy === 'only_network' ? new NetworkOnly() : new StaleWhileRevalidate({ cacheName: 'shell' }),
  })),
});

serwist.addEventListeners();
