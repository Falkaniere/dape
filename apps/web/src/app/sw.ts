/// <reference lib="webworker" />
import { NetworkOnly, StaleWhileRevalidate, Serwist } from 'serwist';
import { cacheRules } from '@/sw/cache-rules';

/**
 * No page is precached: what /onboarding shows depends on whether the sign-up is open.
 * Shell only: no /api/** response is stored (financial data never stays in the browser cache).
 */
const serwist = new Serwist({
  precacheEntries: [],
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: cacheRules.map((rule) => ({
    matcher: rule.matches,
    handler: rule.strategy === 'network_only' ? new NetworkOnly() : new StaleWhileRevalidate({ cacheName: 'shell' }),
  })),
});

serwist.addEventListeners();
