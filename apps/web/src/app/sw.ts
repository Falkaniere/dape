/// <reference lib="webworker" />
import { NetworkOnly, StaleWhileRevalidate, Serwist } from 'serwist';
import { cacheRules } from '@/sw/cache-rules';

/** Shell only: no /api/** response is stored (financial data never stays in the browser cache). */
const serwist = new Serwist({
  precacheEntries: [{ url: '/onboarding', revision: 'v1' }],
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: cacheRules.map((rule) => ({
    matcher: rule.matches,
    handler: rule.strategy === 'network_only' ? new NetworkOnly() : new StaleWhileRevalidate({ cacheName: 'shell' }),
  })),
});

serwist.addEventListeners();
