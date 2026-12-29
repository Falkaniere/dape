// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { WideOnly } from '@/components/wide-only';

function screenOf(wide: boolean) {
  const listeners = new Set<() => void>();
  const query = { matches: wide, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f) };
  vi.stubGlobal('matchMedia', vi.fn(() => query));
  return { resize: (to: boolean) => act(() => { query.matches = to; listeners.forEach((f) => f()); }), listeners };
}
afterEach(() => vi.unstubAllGlobals());

describe('WideOnly', () => {
  it('mounts its content only on a wide screen, and follows the window', () => {
    const { resize, listeners } = screenOf(false);
    const { unmount } = render(<WideOnly>conversa</WideOnly>);
    expect(screen.queryByText('conversa')).not.toBeInTheDocument();
    resize(true);
    expect(screen.getByText('conversa')).toBeInTheDocument();
    resize(false);
    expect(screen.queryByText('conversa')).not.toBeInTheDocument();
    unmount();
    expect(listeners.size).toBe(0);
  });
  it('without a way to know the width, it is not wide', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<WideOnly>conversa</WideOnly>);
    expect(screen.queryByText('conversa')).not.toBeInTheDocument();
  });
});
