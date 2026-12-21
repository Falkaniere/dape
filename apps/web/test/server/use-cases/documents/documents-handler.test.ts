import { describe, expect, it } from 'vitest';
import { handleBatchDecision, handleProcessing } from '@/server/use-cases/documents/documents-handler';
import type { DocumentsHandlerDependencies } from '@/server/use-cases/documents/documents-handler';

const UUID = 'd1111111-1111-4111-8111-111111111111';
const cred = { authorization: 'Bearer jwt', cookies: {} };

function build(authenticated = true) {
  const dep = {
    verifier: { verify: async () => { if (!authenticated) throw new Error('x'); return { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    processing: {
      executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      documents: { get: async () => null },
    },
    decision: {
      executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      batches: { batchProposals: async () => null },
    },
  } as unknown as DocumentsHandlerDependencies;
  return dep;
}

describe('handleProcessing', () => {
  it('without a session → 401; id that is not a UUID → 404; invalid payment_method_id → 422', async () => {
    expect((await handleProcessing(build(false), { documentId: UUID, body: {}, credentials: cred })).status).toBe(401);
    expect((await handleProcessing(build(), { documentId: 'abc', body: { payment_method_id: null }, credentials: cred })).status).toBe(404);
    expect((await handleProcessing(build(), { documentId: UUID, body: { payment_method_id: 3 }, credentials: cred })).status).toBe(422);
  });

  it('nonexistent document or another user\'s → same 404', async () => {
    expect((await handleProcessing(build(), { documentId: UUID, body: { payment_method_id: null }, credentials: cred })).status).toBe(404);
  });
});

describe('handleBatchDecision', () => {
  it('without a session → 401; invalid id or nonexistent batch → 404; invalid mode, extra field or non-UUID ids → 422', async () => {
    expect((await handleBatchDecision(build(false), { batchId: UUID, body: { mode: 'all' }, credentials: cred })).status).toBe(401);
    expect((await handleBatchDecision(build(), { batchId: 'x', body: { mode: 'all' }, credentials: cred })).status).toBe(404);
    expect((await handleBatchDecision(build(), { batchId: UUID, body: { mode: 'all' }, credentials: cred })).status).toBe(404);
    for (const body of [{ mode: 'delete' }, { mode: 'all', extra: 1 }, { mode: 'selected', ids: ['nao-uuid'] }, null]) {
      expect((await handleBatchDecision(build(), { batchId: UUID, body, credentials: cred })).status, JSON.stringify(body)).toBe(422);
    }
  });
});
