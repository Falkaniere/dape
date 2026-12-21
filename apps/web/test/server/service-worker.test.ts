import { describe, expect, it } from 'vitest';
import { apiIsRoute, cacheRules } from '@/sw/cache-rules';

const request = (path: string, destination = 'document') =>
  ({ url: new URL(`https://app.example${path}`), request: { destination: destination } as Request });

describe('service worker: never caches /api', () => {
  it('recognizes API routes', () => {
    expect(apiIsRoute(new URL('https://app.example/api/map'))).toBe(true);
    expect(apiIsRoute(new URL('https://app.example/api'))).toBe(true);
    expect(apiIsRoute(new URL('https://app.example/apiario'))).toBe(false);
  });
  it('the 1st rule sends /api to the network, without cache', () => {
    const [first] = cacheRules;
    expect(first?.strategy).toBe('only_network');
    expect(first?.home(request('/api/chat', 'empty') as never)).toBe(true);
  });
  it('no cache rule matches /api, for any destination', () => {
    for (const destination of ['script', 'style', 'image', 'font', 'document', 'empty']) {
      const cacheable = cacheRules.filter((r) => r.strategy !== 'only_network' && r.home(request('/api/map', destination) as never));
      expect(cacheable, destination).toEqual([]);
    }
  });
  it('the shell\'s static files are served from the cache with revalidation', () => {
    const r = cacheRules.find((x) => x.strategy === 'revalidar' && x.home(request('/_next/static/a.js', 'script') as never));
    expect(r).toBeDefined();
  });
});
