// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePost } from '@/components/spending/use-post';
import { reply } from '../../fixtures/spending-view';

describe('usePost', () => {
  it('tells when it was saved', async () => {
    const onSaved = vi.fn();
    const send = vi.fn(async () => reply(200));
    const { result } = renderHook(() => usePost(send as never, onSaved));
    await act(async () => { expect(await result.current.post('/x', { a: 1 })).toBe(true); });
    expect(send).toHaveBeenCalledWith('/x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ sending: false, error: null });
  });
  it('keeps the reason of a refusal, and has one of its own', async () => {
    const onSaved = vi.fn();
    const replies = [reply(422, { error: { message: 'Não entendi' } }), reply(500)];
    const { result } = renderHook(() => usePost((async () => replies.shift()) as never, onSaved));
    await act(async () => { expect(await result.current.post('/x')).toBe(false); });
    expect(result.current.error).toBe('Não entendi');
    await act(async () => { await result.current.post('/x'); });
    expect(result.current.error).toBe('Não deu para salvar agora. Tente de novo.');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
