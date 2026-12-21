import { describe, expect, it } from 'vitest';
import { handleRegistry } from '@/server/use-cases/registry/handle-registry';
import { fakeHandler } from './fakes';

const KEY = '01890000-0000-7000-8000-000000000001';
const good = { authorization: 'Bearer bom', cookies: {} };
const ACCOUNT = '11111111-1111-4111-8111-111111111111';

describe('handleRegistry', () => {
  it('without a session → 401 and nothing is stored', async () => {
    const { dep, lines } = fakeHandler();
    const r = await handleRegistry(dep, { type: 'accounts', body: { idempotency_key: KEY, name: 'X', type: 'checking' }, credentials: { authorization: null, cookies: {} }, headerKey: null });
    expect(r.status).toBe(401);
    expect(lines).toEqual([]);
  });

  it('a card with closing_day 32 → 422 with a friendly message, no transaction', async () => {
    const { dep, callsExecutor } = fakeHandler();
    const r = await handleRegistry(dep, { type: 'cards', body: { idempotency_key: KEY, name: 'I', closing_day: 32, due_day: 10, payment_account_id: ACCOUNT }, credentials: good, headerKey: null });
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.body)).toContain('entre 1 e 31');
    expect(callsExecutor).toEqual([]);
  });

  it('variable income without a floor → 422 asking for the minimum', async () => {
    const { dep } = fakeHandler();
    const r = await handleRegistry(dep, { type: 'incomes', body: { idempotency_key: KEY, type: 'variable', account_id: ACCOUNT }, credentials: good, headerKey: null });
    expect(r).toEqual({ status: 422, body: { error: { field: 'floor_text', message: 'Qual o mínimo que você costuma receber?' } } });
  });

  it('a body with user_id is rejected (strict)', async () => {
    const { dep, lines } = fakeHandler();
    const r = await handleRegistry(dep, { type: 'accounts', body: { idempotency_key: KEY, name: 'X', type: 'checking', user_id: ACCOUNT }, credentials: good, headerKey: null });
    expect(r.status).toBe(422);
    expect(lines).toEqual([]);
  });

  it('creates with 201, writes in a locked transaction, records idempotency and event', async () => {
    const { dep, lines, events, callsExecutor } = fakeHandler();
    const r = await handleRegistry(dep, { type: 'accounts', body: { idempotency_key: KEY, name: 'Itaú', type: 'checking' }, credentials: good, headerKey: null });
    expect(r).toEqual({ status: 201, body: { id: 'id-1' } });
    expect(lines).toHaveLength(1);
    expect(events).toEqual([['create', 'accounts', 'id-1']]);
    expect(callsExecutor).toEqual([{ sub: ACCOUNT, write: true }]);
  });

  it('the same idempotency_key twice returns the same id and creates a single row', async () => {
    const { dep, lines } = fakeHandler();
    const req = { type: 'accounts', body: { idempotency_key: KEY, name: 'Itaú', type: 'checking' }, credentials: good, headerKey: null };
    const a = await handleRegistry(dep, req);
    const b = await handleRegistry(dep, req);
    expect((b.body as { id: string }).id).toBe((a.body as { id: string }).id);
    expect(b.body).toMatchObject({ repeated: true });
    expect(lines).toHaveLength(1);
  });

  it('accepts the key through the Idempotency-Key header', async () => {
    const { dep, idempotency } = fakeHandler();
    await handleRegistry(dep, { type: 'accounts', body: { name: 'Itaú', type: 'checking' }, credentials: good, headerKey: KEY });
    expect(idempotency.has(KEY)).toBe(true);
  });

  it('archiving a nonexistent id → 404 with the same answer as another user\'s id', async () => {
    const { dep } = fakeHandler([]);
    const r = await handleRegistry(dep, { type: 'archive', body: { idempotency_key: KEY, type: 'account', id: ACCOUNT }, credentials: good, headerKey: null });
    expect(r).toEqual({ status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } });
  });

  it('arquivar registra o evento "arquivar"', async () => {
    const { dep, events } = fakeHandler([ACCOUNT]);
    const r = await handleRegistry(dep, { type: 'archive', body: { idempotency_key: KEY, type: 'account', id: ACCOUNT }, credentials: good, headerKey: null });
    expect(r.status).toBe(201);
    expect(events).toEqual([['archive', 'account', ACCOUNT]]);
  });
});
