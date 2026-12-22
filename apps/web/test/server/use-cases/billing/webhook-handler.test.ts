import { describe, expect, it } from 'vitest';
import { handleWebhook } from '@/server/use-cases/billing/webhook-handler';

const logger = { info: () => undefined, error: () => undefined };
const event = JSON.stringify({ id: 'evt_1', type: 'invoice.paid', data: { object: { subscription: 'sub_1' } } });

function build(options: { valid?: boolean; broken?: boolean } = {}) {
  const seen: string[] = [];
  return {
    seen,
    dep: {
      logger,
      verify: () => options.valid ?? true,
      apply: async (e: { id: string }) => { if (options.broken) throw new Error('x'); seen.push(e.id); return 'applied' as const; },
    },
  };
}

describe('handleWebhook', () => {
  it('applies a signed event', async () => {
    const m = build();
    expect((await handleWebhook(m.dep, { rawBody: event, signature: 's' })).status).toBe(200);
    expect(m.seen).toEqual(['evt_1']);
  });

  it.each([
    [{ valid: false }, event, 400],
    [{}, 'not json', 400],
    [{}, '{"id":"e"}', 400],
    [{ broken: true }, event, 500],
  ])('%o %s → %i', async (options, rawBody, status) => {
    const m = build(options);
    expect((await handleWebhook(m.dep, { rawBody, signature: 's' })).status).toBe(status);
    expect(m.seen).toEqual([]);
  });
});
