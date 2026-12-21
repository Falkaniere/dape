import { describe, expect, it } from 'vitest';
import { handleUpload } from '@/server/use-cases/documents/handle-upload';
import type { UploadGateDependencies } from '@/server/use-cases/documents/handle-upload';

const pdf = new TextEncoder().encode('%PDF-1.4\nx');
const cred = { authorization: 'Bearer jwt-user', cookies: {} };

function build(authenticated = true) {
  const saved: string[] = [];
  const dep = {
    verifier: { verify: async () => { if (!authenticated) throw new Error('x'); return { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    upload: {
      executor: { withUserTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      documents: { get: async () => null, markProcessed: async () => undefined, findByHash: async () => null, insert: async () => true },
      storage: { send: async (token: string) => void saved.push(token), download: async () => new Uint8Array() },
      clock: { today: () => '2027-03-01', now: () => new Date('2027-03-01T00:00:00Z') },
      ids: () => 'doc-1',
    },
  } as unknown as UploadGateDependencies;
  return { dep, saved };
}

describe('handleUpload', () => {
  it('without a session → 401', async () => {
    expect((await handleUpload(build(false).dep, { bytes: pdf, credentials: cred })).status).toBe(401);
  });

  it('valid PDF → 201 and the user\'s token (never another key) goes to storage', async () => {
    const m = build();
    const r = await handleUpload(m.dep, { bytes: pdf, credentials: cred });
    expect(r).toEqual({ status: 201, body: { document_id: 'doc-1', source: 'pdf' } });
    expect(m.saved).toEqual(['jwt-user']);
  });

  it('invalid type → 422; too large → 413', async () => {
    const m = build();
    expect((await handleUpload(m.dep, { bytes: new Uint8Array([0x4d, 0x5a]), credentials: cred })).status).toBe(422);
    const large = new Uint8Array(20 * 1024 * 1024 + 1);
    large.set(pdf);
    expect((await handleUpload(m.dep, { bytes: large, credentials: cred })).status).toBe(413);
  });
});
