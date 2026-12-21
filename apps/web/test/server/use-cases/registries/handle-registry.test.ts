import { describe, expect, it } from 'vitest';
import { handleRegistry } from '@/server/use-cases/registries/handle-registry';
import { gateFalse } from './fakes';

const Key = '01890000-0000-7000-8000-000000000001';
const good = { authorization: 'Bearer good', cookies: {} };
const Account = '11111111-1111-4111-8111-111111111111';

describe('handleRegistry', () => {
  it('without a session → 401 and nothing is saved', async () => {
    const { dep, lines } = gateFalse();
    const r = await handleRegistry(dep, { type: 'accounts', body: { idempotency_key: Key, name: 'X', type: 'checking' }, credentials: { authorization: null, cookies: {} }, headerKey: null });
    expect(r.status).toBe(401);
    expect(lines).toEqual([]);
  });

  it('a card with closing_day 32 → 422 with a friendly message, without a transaction', async () => {
    const { dep, executorCalls } = gateFalse();
    const r = await handleRegistry(dep, { type: 'cards', body: { idempotency_key: Key, name: 'I', day_closing: 32, day_due_date: 10, account_payment_id: Account }, credentials: good, headerKey: null });
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.body)).toContain('entre 1 e 31');
    expect(executorCalls).toEqual([]);
  });

  it('a variable income without a floor → 422 asking for the minimum', async () => {
    const { dep } = gateFalse();
    const r = await handleRegistry(dep, { type: 'incomes', body: { idempotency_key: Key, type: 'variable', account_id: Account }, credentials: good, headerKey: null });
    expect(r).toEqual({ status: 422, body: { error: { field: 'floor_text', message: 'Qual o mínimo que você costuma receber?' } } });
  });

  it('a body with user_id is rejected (strict)', async () => {
    const { dep, lines } = gateFalse();
    const r = await handleRegistry(dep, { type: 'accounts', body: { idempotency_key: Key, name: 'X', type: 'checking', user_id: Account }, credentials: good, headerKey: null });
    expect(r.status).toBe(422);
    expect(lines).toEqual([]);
  });

  it('creates with 201, writes in a transaction with a lock, records idempotency and event', async () => {
    const { dep, lines, events, executorCalls } = gateFalse();
    const r = await handleRegistry(dep, { type: 'accounts', body: { idempotency_key: Key, name: 'Itaú', type: 'checking' }, credentials: good, headerKey: null });
    expect(r).toEqual({ status: 201, body: { id: 'id-1' } });
    expect(lines).toHaveLength(1);
    expect(events).toEqual([['create', 'accounts', 'id-1']]);
    expect(executorCalls).toEqual([{ sub: Account, write: true }]);
  });

  it('the same idempotency_key twice returns the same id and creates a single row', async () => {
    const { dep, lines } = gateFalse();
    const req = { type: 'accounts', body: { idempotency_key: Key, name: 'Itaú', type: 'checking' }, credentials: good, headerKey: null };
    const a = await handleRegistry(dep, req);
    const b = await handleRegistry(dep, req);
    expect((b.body as { id: string }).id).toBe((a.body as { id: string }).id);
    expect(b.body).toMatchObject({ repeated: true });
    expect(lines).toHaveLength(1);
  });

  it('accepts the key through the Idempotency-Key header', async () => {
    const { dep, idempotencies } = gateFalse();
    await handleRegistry(dep, { type: 'accounts', body: { name: 'Itaú', type: 'checking' }, credentials: good, headerKey: Key });
    expect(idempotencies.has(Key)).toBe(true);
  });

  it('archiving a nonexistent id → 404 with the same answer as for another user\'s id', async () => {
    const { dep } = gateFalse([]);
    const r = await handleRegistry(dep, { type: 'archive', body: { idempotency_key: Key, type: 'account', id: Account }, credentials: good, headerKey: null });
    expect(r).toEqual({ status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } });
  });

  it('arquivar registra o evento "arquivar"', async () => {
    const { dep, events } = gateFalse([Account]);
    const r = await handleRegistry(dep, { type: 'archive', body: { idempotency_key: Key, type: 'account', id: Account }, credentials: good, headerKey: null });
    expect(r.status).toBe(201);
    expect(events).toEqual([['archive', 'account', Account]]);
  });
});
