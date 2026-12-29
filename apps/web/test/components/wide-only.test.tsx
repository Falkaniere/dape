// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { WideOnly } from '@/components/wide-only';

function screenOf(wide: boolean) {
  const listeners = new Set<() => void>();
  const query = { matches: wide, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f) };
  vi.stubGlobal('matchMedia', vi.fn(() => query));
  return { resize: (to: boolean) => act(() => { query.matches = to; listeners.forEach((f) => f()); }), listeners };
}
afterEach(() => vi.unstubAllGlobals());

describe('WideOnly', () => {
  it('mounts its content on the first wide screen and keeps what was typed when the window gets narrow', () => {
    const { resize, listeners } = screenOf(false);
    const { unmount } = render(<WideOnly><input aria-label="Mensagem" /></WideOnly>);
    expect(screen.queryByLabelText('Mensagem')).not.toBeInTheDocument();
    resize(true);
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'mercado' } });
    resize(false);
    resize(true);
    expect(screen.getByLabelText('Mensagem')).toHaveValue('mercado');
    unmount();
    expect(listeners.size).toBe(0);
  });
  it('without a way to know the width, it is not wide', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<WideOnly>conversa</WideOnly>);
    expect(screen.queryByText('conversa')).not.toBeInTheDocument();
  });
});
