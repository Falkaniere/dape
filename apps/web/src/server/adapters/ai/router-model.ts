import type { RouteAi } from '../../ports/client-ai';
import type { ModelAi } from './prices';
export type Effort = 'low' | 'medium' | 'high';
export type EffortByRoute = Partial<Record<RouteAi, Effort>>;

export type Routing = { model: ModelAi; effort: Effort; timeoutMs: number; useFallback: boolean };

/** Text → Haiku; attachment (PDF/image) → Sonnet with server-side fallback. Effort adjustable until the evaluation (T42). */
export function routeModel(route: RouteAi, effort: EffortByRoute = {}): Routing {
  if (route === 'text') {
    return { model: 'claude-haiku-5-5', effort: effort.text ?? 'low', timeoutMs: 30_000, useFallback: false };
  }
  return { model: 'claude-sonnet-5-5', effort: effort.attachment ?? 'medium', timeoutMs: 120_000, useFallback: true };
}
