import { describe, expect, it, vi } from 'vitest';

const redirect = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ redirect }));

import RootPage from '@/app/page';

describe('RootPage', () => {
  it('opens Agora, because the bare address has no screen of its own', () => {
    RootPage();
    expect(redirect).toHaveBeenCalledExactlyOnceWith('/now');
  });
});
