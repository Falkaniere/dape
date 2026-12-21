import { describe, expect, it } from 'vitest';
import { batchHandleDecision, handleProcessing } from '@/server/use-cases/documents/gate-documents';
import type { DocumentsGateDependencies } from '@/server/use-cases/documents/gate-documents';

const UUID = 'd1111111-1111-4111-8111-111111111111';
const cred = { authorization: 'Bearer jwt', cookies: {} };

function build(authenticated = true) {
  const dep = {
    verifier: { verify: async () => { if (!authenticated) throw new Error('x'); return { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    processing: {
      executor: { withUserTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      documents: { get: async () => null },
    },
    decision: {
      executor: { withUserTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      batches: { batchProposals: async () => null },
    },
  } as unknown as DocumentsGateDependencies;
  return dep;
}

describe('handleProcessing', () => {
  it('without a session → 401; an id that is not a UUID → 404; an invalid method_id → 422', async () => {
    expect((await handleProcessing(build(false), { documentId: UUID, body: {}, credentials: cred })).status).toBe(401);
    expect((await handleProcessing(build(), { documentId: 'abc', body: { method_id: null }, credentials: cred })).status).toBe(404);
    expect((await handleProcessing(build(), { documentId: UUID, body: { method_id: 3 }, credentials: cred })).status).toBe(422);
  });

  it('a nonexistent document or another user\'s → the same 404', async () => {
    expect((await handleProcessing(build(), { documentId: UUID, body: { method_id: null }, credentials: cred })).status).toBe(404);
  });
});

describe('batchHandleDecision', () => {
  it('without a session → 401; an invalid id or a nonexistent batch → 404; an invalid mode, an extra field or ids that are not UUIDs → 422', async () => {
    expect((await batchHandleDecision(build(false), { batchId: UUID, body: { mode: 'all' }, credentials: cred })).status).toBe(401);
    expect((await batchHandleDecision(build(), { batchId: 'x', body: { mode: 'all' }, credentials: cred })).status).toBe(404);
    expect((await batchHandleDecision(build(), { batchId: UUID, body: { mode: 'all' }, credentials: cred })).status).toBe(404);
    for (const body of [{ mode: 'erase' }, { mode: 'all', extra: 1 }, { mode: 'selected', ids: ['not-uuid'] }, null]) {
      expect((await batchHandleDecision(build(), { batchId: UUID, body, credentials: cred })).status, JSON.stringify(body)).toBe(422);
    }
  });
});
