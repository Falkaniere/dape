// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useWide } from '@/components/use-wide';

afterEach(() => vi.unstubAllGlobals());

describe('useWide', () => {
  it.each([true, false])('says what the media query says: %s', (matches) => {
    const query = vi.fn(() => ({ matches, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal('matchMedia', query);
    expect(renderHook(() => useWide()).result.current).toBe(matches);
    expect(query).toHaveBeenCalledWith('(min-width: 64rem)');
  });
});
