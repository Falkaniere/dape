// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { CaptureInstallPrompt } from '@/components/install/capture-install-prompt';
import { createInstallPromptStore } from '@/client/install/prompt-store';

describe('CaptureInstallPrompt', () => {
  it('captures the browser offer while mounted and renders nothing', () => {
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
