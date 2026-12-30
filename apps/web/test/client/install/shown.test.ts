// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INSTALL_SHOWN_COOKIE, isKept, markShown, wasShown } from '@/client/install/shown';
import { snooze } from '@/client/install/snooze';

const local = () => localStorage;
const forbidden = (): Storage => { throw new Error('SecurityError'); };

describe('install invitation shown once', () => {
  beforeEach(() => localStorage.clear());

  it('is remembered in the browser right away, and by the server for longer', () => {
    const send = vi.fn(async () => new Response(null, { status: 204 }));
    expect(wasShown(local, '')).toBe(false);
    markShown(local, send);
    expect(wasShown(local, '')).toBe(true);
    expect(send).toHaveBeenCalledWith('/api/install/shown', { method: 'POST', keepalive: true });
  });
  it('is still remembered by the cookie when Safari clears the storage', () => {
    expect(wasShown(local, `other=1; ${INSTALL_SHOWN_COOKIE}=1`)).toBe(true);
    expect(wasShown(local, `x${INSTALL_SHOWN_COOKIE}=1`)).toBe(false);
  });
  it('knows whether the server keeps it, whatever the browser remembers', () => {
    markShown(local, async () => new Response(null, { status: 204 }));
    expect(isKept('')).toBe(false);
    expect(isKept(`${INSTALL_SHOWN_COOKIE}=1`)).toBe(true);
  });
  it('counts for who dismissed it before it was shown only once', () => {
    snooze(local, 1);
    expect(wasShown(local, '')).toBe(true);
  });
  it('counts as shown when storage is blocked, so it does not come back on every visit', () => {
    expect(wasShown(forbidden, '')).toBe(true);
  });
  it('survives blocked storage and no connection', async () => {
    expect(() => markShown(forbidden, () => Promise.reject(new Error('offline')))).not.toThrow();
    await Promise.resolve();
  });
});
