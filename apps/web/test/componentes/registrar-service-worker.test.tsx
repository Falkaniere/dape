// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { RegistrarServiceWorker } from '@/componentes/registrar-service-worker';

afterEach(() => vi.unstubAllEnvs());

describe('RegistrarServiceWorker', () => {
  it('em produção registra /sw.js', () => {
    const register = vi.fn(async () => ({}));
    vi.stubEnv('NODE_ENV', 'production');
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    render(<RegistrarServiceWorker />);
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });
  it('em desenvolvimento não registra', () => {
    const register = vi.fn(async () => ({}));
    vi.stubEnv('NODE_ENV', 'development');
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    render(<RegistrarServiceWorker />);
    expect(register).not.toHaveBeenCalled();
  });
});
