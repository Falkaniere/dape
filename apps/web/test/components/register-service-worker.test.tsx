// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { RegisterServiceWorker } from '@/components/register-service-worker';

afterEach(() => vi.unstubAllEnvs());

describe('RegisterServiceWorker', () => {
  it('in production it registers /sw.js', () => {
    const register = vi.fn(async () => ({}));
    vi.stubEnv('NODE_ENV', 'production');
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    render(<RegisterServiceWorker />);
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });
  it('in development it does not register', () => {
    const register = vi.fn(async () => ({}));
    vi.stubEnv('NODE_ENV', 'development');
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    render(<RegisterServiceWorker />);
    expect(register).not.toHaveBeenCalled();
  });
});
