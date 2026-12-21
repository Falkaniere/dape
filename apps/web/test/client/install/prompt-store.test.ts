import { describe, expect, it, vi } from 'vitest';
import { createInstallPromptStore } from '@/client/install/prompt-store';

const offer = () => new Event('beforeinstallprompt', { cancelable: true });

describe('install prompt store', () => {
  it('keeps the browser offer, suppresses the default banner and notifies', () => {
    const store = createInstallPromptStore();
    const target = new EventTarget();
    const listener = vi.fn();
    store.connect(target);
    store.subscribe(listener);
    const event = offer();
    target.dispatchEvent(event);
    expect(store.get()).toBe(event);
    expect(event.defaultPrevented).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it('drops the offer once the app is installed', () => {
    const store = createInstallPromptStore();
    const target = new EventTarget();
    store.connect(target);
    target.dispatchEvent(offer());
    target.dispatchEvent(new Event('appinstalled'));
    expect(store.get()).toBeNull();
  });
  it('stops listening after disconnecting and unsubscribing', () => {
    const store = createInstallPromptStore();
    const target = new EventTarget();
    const listener = vi.fn();
    const disconnect = store.connect(target);
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    target.dispatchEvent(offer());
    expect(listener).not.toHaveBeenCalled();
    disconnect();
    target.dispatchEvent(new Event('appinstalled'));
    expect(store.get()).not.toBeNull();
  });
});
