import { describe, expect, it } from 'vitest';
import { isApiRoute, cacheRules } from '@/sw/cache-rules';

const request = (path: string, destination = 'document') =>
  ({ url: new URL(`https://app.example${path}`), request: { destination: destination } as Request });

describe('service worker: never caches /api', () => {
  it('recognizes API routes', () => {
    expect(isApiRoute(new URL('https://app.example/api/transactions'))).toBe(true);
    expect(isApiRoute(new URL('https://app.example/api'))).toBe(true);
    expect(isApiRoute(new URL('https://app.example/apiario'))).toBe(false);
  });
  it('the 1st rule sends /api to the network, without cache', () => {
    const [first] = cacheRules;
    expect(first?.strategy).toBe('network_only');
    expect(first?.matches(request('/api/chat', 'empty') as never)).toBe(true);
  });
  it('no cache rule matches /api, whatever the destination', () => {
    for (const destination of ['script', 'style', 'image', 'font', 'document', 'empty']) {
      const cacheable = cacheRules.filter((r) => r.strategy !== 'network_only' && r.matches(request('/api/transactions', destination) as never));
      expect(cacheable, destination).toEqual([]);
    }
  });
  it('shell statics are served from cache with revalidation', () => {
    const r = cacheRules.find((x) => x.strategy === 'revalidate' && x.matches(request('/_next/static/a.js', 'script') as never));
    expect(r).toBeDefined();
  });
});
