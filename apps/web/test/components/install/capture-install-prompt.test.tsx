// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { CaptureInstallPrompt } from '@/components/install/capture-install-prompt';
import { createInstallPromptStore } from '@/client/install/prompt-store';

const browsingAs = (userAgent: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);

describe('CaptureInstallPrompt', () => {
  afterEach(() => vi.restoreAllMocks());

  it('leaves the browser banner alone on a computer', () => {
    browsingAs('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0 Safari/537.36');
    const store = createInstallPromptStore();
    render(<CaptureInstallPrompt store={store} />);
    const event = new Event('beforeinstallprompt', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(store.get()).toBeNull();
  });
  it('captures the browser offer while mounted and renders nothing', () => {
    browsingAs('Mozilla/5.0 (Linux; Android 10; K) Chrome/142.0.0.0 Mobile Safari/537.36');
    const store = createInstallPromptStore();
    const { container, unmount } = render(<CaptureInstallPrompt store={store} />);
    expect(container).toBeEmptyDOMElement();
    const event = new Event('beforeinstallprompt');
    window.dispatchEvent(event);
    expect(store.get()).toBe(event);
    unmount();
    window.dispatchEvent(new Event('appinstalled'));
    expect(store.get()).toBe(event);
  });
});
