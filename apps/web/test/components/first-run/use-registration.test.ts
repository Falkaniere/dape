// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useRegistration } from '@/components/first-run/use-registration';
import { fakeSend } from './support';

const URL_A = '/api/registry/accounts';

describe('useRegistration', () => {
  it('keeps the key on a retry and changes it after a success', async () => {
    const { send, calls } = fakeSend({ status: 422, body: { error: { message: 'Dê um nome.' } } }, { status: 201, body: { id: 'a' } });
    const { result } = renderHook(() => useRegistration(send));
    await act(async () => expect(await result.current.register(URL_A, {})).toEqual({ ok: false }));
    expect(result.current.error).toBe('Dê um nome.');
    await act(async () => expect(await result.current.register(URL_A, {})).toEqual({ ok: true, id: 'a' }));
    expect(result.current.error).toBeNull();
    await act(async () => void (await result.current.register(URL_A, {})));
    const keys = calls().map((c) => c.body['idempotency_key']);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[1]);
  });
  it('without network, shows a message and unlocks the form', async () => {
    const { result } = renderHook(() => useRegistration(vi.fn(async () => { throw new TypeError('offline'); }) as never));
    await act(async () => void (await result.current.register(URL_A, {})));
    expect(result.current).toMatchObject({ sending: false, error: 'Não deu para salvar agora. Tente de novo.' });
  });
});
