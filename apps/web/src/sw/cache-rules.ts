/** Service worker cache rules (shell only). Pure, so they can be tested outside the browser. */
export type CacheStrategy = 'only_network' | 'revalidar';

export interface CacheRule {
  strategy: CacheStrategy;
  home(context: { url: URL; request: Request }): boolean;
}

export function apiIsRoute(url: URL): boolean {
  return url.pathname === '/api' || url.pathname.startsWith('/api/');
}

const SHELL_DESTINATIONS = new Set(['script', 'style', 'font', 'image']);

/** Order matters: the /api rule comes first and nothing from it is cached. */
export const cacheRules: readonly CacheRule[] = [
  { strategy: 'only_network', home: ({ url }) => apiIsRoute(url) },
  { strategy: 'revalidar', home: ({ url, request }) => !apiIsRoute(url) && SHELL_DESTINATIONS.has(request.destination) },
];
