/** Service worker cache rules (shell only). Pure, so they can be tested outside the browser. */
export type StrategyCache = 'network_only' | 'revalidate';

export interface RuleCache {
  strategy: StrategyCache;
  matches(context: { url: URL; request: Request }): boolean;
}

export function isApiRoute(url: URL): boolean {
  return url.pathname === '/api' || url.pathname.startsWith('/api/');
}

const DESTINATIONS_SHELL = new Set(['script', 'style', 'font', 'image']);

/** Order matters: the /api rule comes first and nothing from it is cached. */
export const cacheRules: readonly RuleCache[] = [
  { strategy: 'network_only', matches: ({ url }) => isApiRoute(url) },
  { strategy: 'revalidate', matches: ({ url, request }) => !isApiRoute(url) && DESTINATIONS_SHELL.has(request.destination) },
];
