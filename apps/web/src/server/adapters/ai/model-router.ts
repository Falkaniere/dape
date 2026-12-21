import type { AiRoute } from '../../ports/ai-client';
import type { AiModel } from './prices';
export type Effort = 'low' | 'medium' | 'high';
export type EffortByRoute = Partial<Record<AiRoute, Effort>>;

export type Routing = { model: AiModel; effort: Effort; timeoutMs: number; useFallback: boolean };

/** Text → Haiku; attachment (PDF/image) → Sonnet with server-side fallback. Effort is adjustable until the evaluation (T42). */
export function routeModel(route: AiRoute, effort: EffortByRoute = {}): Routing {
  if (route === 'text') {
    return { model: 'claude-haiku-5-5', effort: effort.text ?? 'low', timeoutMs: 30_000, useFallback: false };
  }
  return { model: 'claude-sonnet-5-5', effort: effort.attachment ?? 'medium', timeoutMs: 120_000, useFallback: true };
}
