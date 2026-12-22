import { z } from 'zod';
import type { ResponseHttp } from '../registry/handle-registry';
import type { Logger } from '../../ports/logger';
import type { ProviderEvent } from './sync-subscription';

export interface WebhookDependencies {
  verify: (rawBody: string, signature: string | null) => boolean;
  apply: (event: ProviderEvent) => Promise<unknown>;
  logger: Logger;
}

const schema = z.object({ id: z.string(), type: z.string(), data: z.object({ object: z.record(z.string(), z.unknown()) }) });

function parse(rawBody: string): ProviderEvent | null {
  try {
    return schema.safeParse(JSON.parse(rawBody)).data ?? null;
  } catch {
    return null;
  }
}

/** POST /api/billing/webhook. Public route: the signature is what authenticates it. A 500 makes the provider retry. */
export async function handleWebhook(dep: WebhookDependencies, req: { rawBody: string; signature: string | null }): Promise<ResponseHttp> {
  const event = dep.verify(req.rawBody, req.signature) ? parse(req.rawBody) : null;
  if (!event) return { status: 400, body: { error: { field: 'signature', message: 'Evento inválido.' } } };
  try {
    await dep.apply(event);
    return { status: 200, body: { received: true } };
  } catch {
    dep.logger.error({ route: 'billing/webhook', status: 500, duration_ms: 0 });
    return { status: 500, body: { error: { field: 'event', message: 'Não processado.' } } };
  }
}
