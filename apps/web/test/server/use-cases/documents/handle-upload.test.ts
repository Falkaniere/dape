import { describe, expect, it } from 'vitest';
import { handleUpload } from '@/server/use-cases/documents/handle-upload';
import type { HandlerDependenciesUpload } from '@/server/use-cases/documents/handle-upload';
import { fakeBilling } from '../../../support/entitlement';

const pdf = new TextEncoder().encode('%PDF-1.4\nx');
const cred = { authorization: 'Bearer jwt-do-usuario', cookies: {} };

function build(authenticated = true) {
  const stored: string[] = [];
  const dep = {
    verifier: { verify: async () => { if (!authenticated) throw new Error('x'); return { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    upload: {
      executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      documents: { get: async () => null, markProcessed: async () => undefined, findByHash: async () => null, insert: async () => true },
      storage: { send: async (token: string) => void stored.push(token), download: async () => new Uint8Array() },
      clock: { today: () => '2027-03-01', now: () => new Date('2027-03-01T00:00:00Z') },
      ids: () => 'doc-1',
    },
  } as unknown as HandlerDependenciesUpload;
  return { dep, stored };
}

describe('handleUpload', () => {
  it('without a session → 401', async () => {
    expect((await handleUpload(build(false).dep, { bytes: pdf, credentials: cred })).status).toBe(401);
  });

  it('valid PDF → 201 and the user\'s token (never another key) goes to storage', async () => {
    const m = build();
    const r = await handleUpload(m.dep, { bytes: pdf, credentials: cred });
    expect(r).toEqual({ status: 201, body: { document_id: 'doc-1', source: 'pdf' } });
    expect(m.stored).toEqual(['jwt-do-usuario']);
  });

  it('invalid type → 422; too large → 413', async () => {
    const m = build();
    expect((await handleUpload(m.dep, { bytes: new Uint8Array([0x4d, 0x5a]), credentials: cred })).status).toBe(422);
    const large = new Uint8Array(20 * 1024 * 1024 + 1);
    large.set(pdf);
    expect((await handleUpload(m.dep, { bytes: large, credentials: cred })).status).toBe(413);
  });
});

describe('handleUpload with plan limits', () => {
  it.each([
    [{ access: 'read_only' as const }, 403],
    [{ documentsUsed: 20 }, 429],
  ])('%o → %i with the message', async (state, status) => {
    const m = build();
    const upload = { ...m.dep.upload, billing: fakeBilling({ entitlement: state }).billing };
    const r = await handleUpload({ ...m.dep, upload }, { bytes: pdf, credentials: cred });
    expect(r.status).toBe(status);
    expect(r.body).toMatchObject({ error: { field: 'plan', message: expect.stringContaining('plano') } });
    expect(m.stored).toEqual([]);
  });
});
